import 'dotenv/config';
import express from 'express';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('La clave GEMINI_API_KEY no está configurada en el panel Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanGeminiJsonString(rawText: string | undefined): string {
  let cleaned = (rawText ?? '').trim();
  // Eliminar bloques Markdown ```json ... ``` o ``` ... ```
  cleaned = cleaned
    .replace(/^```(?:json|JSON)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned.startsWith('{') && !cleaned.startsWith('[')) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
  }
  return cleaned || '{}';
}

function parseCleanGeminiJson<T>(rawText: string | undefined): T {
  const cleaned = cleanGeminiJsonString(rawText);
  return JSON.parse(cleaned) as T;
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(msg);
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'> & { model?: string }
): Promise<GenerateContentResponse> {
  const primaryModel = params.model ?? 'gemini-4-hydrogen';
  const fallbackModel = 'gemini-3.1-flash-lite';
  const modelsToTry =
    primaryModel === fallbackModel
      ? [primaryModel, primaryModel]
      : [primaryModel, primaryModel, fallbackModel];

  let lastError: unknown;
  for (let attempt = 0; attempt < modelsToTry.length; attempt += 1) {
    const model = modelsToTry[attempt];
    try {
      return await ai.models.generateContent({
        ...params,
        model,
      });
    } catch (err: unknown) {
      lastError = err;
      if (!isRetryableGeminiError(err) || attempt === modelsToTry.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '60mb' }));

  app.post('/api/gemini/feedback', async (req, res) => {
    try {
      const { topicNumber, topicTitle, specialty, intro, body, conclusion, normativaList } = req.body ?? {};
      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema para analizar.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Actúa como miembro experto de un tribunal de oposiciones docentes de Geografía e Historia (Secundaria) en la Comunidad Foral de Navarra.
Evalúa el siguiente borrador de tema de oposición para la especialidad "${specialty ?? 'Geografía e Historia (Secundaria)'}":

TEMA ${topicNumber ?? ''}: ${topicTitle}
NORMATIVA FORAL VERIFICADA POR EL OPOSITOR: ${Array.isArray(normativaList) ? normativaList.join(', ') : 'DF 67/2022, OF 64/2022, DF 72/2021'}

[CAJA 1 - INTRODUCCIÓN]
${intro ?? ''}

[CAJA 2 - DESARROLLO]
${body ?? ''}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA EN NAVARRA]
${conclusion ?? ''}

Proporciona feedback conciso, riguroso y práctico en español adaptado a los criterios de corrección de Navarra (enfoque competencial LOMLOE/DF 67/2022, Situaciones de Aprendizaje, rigor científico y extensión óptima de ~750 palabras para examen escrito en 2 caras).`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Valoración global en 2 frases sobre el nivel ante tribunal en Navarra.',
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 2-3 puntos fuertes concretos del borrador.',
              },
              navarraAlignment: {
                type: Type.STRING,
                description: 'Evaluación de la vinculación con la normativa foral (DF 67/2022, OF 64/2022, DF 72/2021) y el entorno de Navarra.',
              },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 2-3 mejoras prioritarias para subir nota.',
              },
            },
            required: ['summary', 'strengths', 'navarraAlignment', 'improvements'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al generar feedback con Gemini.';
      console.error('Error in /api/gemini/feedback:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/mnemonic', async (req, res) => {
    try {
      const { topicNumber, topicTitle, specialty, body } = req.body ?? {};
      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Genera 2 reglas mnemotécnicas memorables y ultra prácticas para un opositor de "${specialty ?? 'Secundaria'}" en Navarra que estudia el Tema ${topicNumber ?? ''}: "${topicTitle}".
Contenido clave del tema:
${body ?? ''}

Cada regla debe ayudar a recordar una secuencia exacta, clasificación o esquema en el examen bajo presión (por ejemplo: acrónimos, tríadas geográficas/históricas o anclajes visuales). Responde en español.`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mnemonics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Título breve con el acrónimo o fórmula clave.',
                    },
                    detail: {
                      type: Type.STRING,
                      description: 'Explicación concisa de cómo aplicarlo en el examen.',
                    },
                  },
                  required: ['title', 'detail'],
                },
              },
            },
            required: ['mnemonics'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{ mnemonics?: Array<{ title: string; detail: string }> }>(
        response.text
      );
      res.json({ mnemonics: Array.isArray(parsed.mnemonics) ? parsed.mnemonics : [] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al generar mnemotecnia con Gemini.';
      console.error('Error in /api/gemini/mnemonic:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/compare-recall', async (req, res) => {
    try {
      const { topicNumber, topicTitle, recallText, masterText } = req.body ?? {};
      if (!recallText || !masterText) {
        res.status(400).json({ error: 'Falta texto de evocación o tema maestro para comparar.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Compara la evocación libre escrita de memoria por un opositor (sin apuntes) frente al Tema Maestro de referencia para el Tema ${topicNumber ?? ''}: "${topicTitle ?? ''}".

EVOCACIÓN DEL OPOSITOR:
${recallText}

TEMA MAESTRO DE REFERENCIA:
${masterText}

Calcula un porcentaje realista de retención de conceptos estructurales (0 a 100), enumera conceptos bien recordados, olvidos concretos detectados y un consejo breve de consolidación.`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              retentionPercent: {
                type: Type.INTEGER,
                description: 'Porcentaje entero de 0 a 100 de retención estructural.',
              },
              coveredConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-4 puntos que el opositor evocó correctamente.',
              },
              missedConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 olvidos o matices que faltaron respecto al tema maestro.',
              },
              actionableTip: {
                type: Type.STRING,
                description: 'Recomendación práctica de 1 frase para el próximo repaso.',
              },
            },
            required: ['retentionPercent', 'coveredConcepts', 'missedConcepts', 'actionableTip'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al comparar evocación con Gemini.';
      console.error('Error in /api/gemini/compare-recall:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/summarize-topic-pdf', async (req, res) => {
    try {
      const { fileName, pdfBase64, plainText, specialty, normativaList, fallbackNumber, existingBlocks } = req.body ?? {};
      if (!pdfBase64 && !plainText) {
        res.status(400).json({ error: 'Falta el contenido del PDF o documento para resumir.' });
        return;
      }

      const ai = getAiClient();
      const normativaStr =
        Array.isArray(normativaList) && normativaList.length > 0
          ? normativaList.join(', ')
          : 'Decreto Foral 67/2022, Orden Foral 64/2022, Decreto Foral 72/2021';
      const blocksStr =
        Array.isArray(existingBlocks) && existingBlocks.length > 0
          ? existingBlocks.join(', ')
          : 'Geografía Física, Geografía Humana, Historia Antigua, Historia Medieval, Historia Moderna, Historia Contemporánea, Historia del Arte, Didáctica Foral';

      const instruction = `Actúa como preparador experto de oposiciones de "${specialty ?? 'Geografía e Historia (Secundaria)'}" en la Comunidad Foral de Navarra.
Analiza el documento adjunto ("${fileName ?? 'Tema.pdf'}") y elabora un tema completo resumido, riguroso y listo para imprimir/estudiar (en torno a 700-750 palabras en total entre introducción, desarrollo y conclusión) alineado con la normativa de Navarra vigente: ${normativaStr}.

Distribuye el contenido exactamente en las 4 cajas de trabajo:
1. intro (Caja 1): Marco curricular y contextualización normativa en Navarra (~100 palabras), redactada de forma que pueda servir como base común reutilizable para los temas de su mismo bloque temático.
2. body (Caja 2): Desarrollo científico estructurado en epígrafes numerados claros y concisos (~480 palabras).
3. conclusion (Caja 3): Conclusión y trasposición didáctica en el aula navarra con Situación de Aprendizaje y atención a la diversidad DUA (~110 palabras), reutilizable dentro del mismo bloque para optimizar el estudio.
4. mnemonics (Caja 4): 2 reglas mnemotécnicas o acrónimos clave para memorizar el esquema en examen.

Para facilitar la agrupación por bloques del temario, asigna el campo "block" usando preferentemente uno de estos bloques existentes cuando encaje (${blocksStr}) o un nombre de bloque normativo breve y uniforme para toda la especialidad.
Extrae también el número del tema si aparece en el documento o nombre de archivo (si no, usa "${fallbackNumber ?? '01'}"), un título oficial limpio, el código normativo principal aplicable, la aplicación práctica en el aula navarra y un consejo breve para el tribunal.`;

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (pdfBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: String(pdfBase64),
          },
        });
      }
      if (plainText) {
        parts.push({
          text: `CONTENIDO DEL DOCUMENTO:\n${String(plainText).slice(0, 80000)}`,
        });
      }
      parts.push({ text: instruction });

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topicNumber: { type: Type.STRING, description: 'Número del tema de 2 dígitos, ej. 04' },
              topicTitle: { type: Type.STRING, description: 'Título oficial limpio del tema' },
              block: { type: Type.STRING, description: 'Bloque temático al que pertenece' },
              normativaCode: { type: Type.STRING, description: 'Referencia principal foral, ej. DF 67/2022 · Saberes' },
              aulaApplication: { type: Type.STRING, description: 'Propuesta práctica breve en el aula de Navarra' },
              tribunalTip: { type: Type.STRING, description: 'Consejo práctico de 1 frase para destacar ante el tribunal' },
              intro: { type: Type.STRING, description: 'Caja 1: Introducción fija y marco normativo en Navarra' },
              body: { type: Type.STRING, description: 'Caja 2: Desarrollo científico por epígrafes' },
              conclusion: { type: Type.STRING, description: 'Caja 3: Conclusión y trasposición didáctica en Navarra' },
              mnemonics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['title', 'detail'],
                },
              },
            },
            required: [
              'topicNumber',
              'topicTitle',
              'block',
              'normativaCode',
              'aulaApplication',
              'tribunalTip',
              'intro',
              'body',
              'conclusion',
              'mnemonics',
            ],
          },
        },
      });

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al resumir el PDF con Gemini.';
      console.error('Error in /api/gemini/summarize-topic-pdf:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/overwrite-topic-ai', async (req, res) => {
    try {
      const {
        topicNumber,
        topicTitle,
        block,
        normativaDetails,
        jsonBaseText,
        textSources,
        pdfAttachments,
      } = req.body ?? {};

      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título oficial del tema.' });
        return;
      }

      const ai = getAiClient();
      const normativaLines = Array.isArray(normativaDetails) && normativaDetails.length > 0
        ? normativaDetails
            .map(
              (n: { code?: string; title?: string; quote?: string }) =>
                `- ${n.code ?? ''}${n.title ? ` (${n.title})` : ''}: ${n.quote ?? ''}`
            )
            .join('\n')
        : '- DF 67/2022: Currículo ESO en la Comunidad Foral de Navarra\n- OF 64/2022: Evaluación continua y formativa\n- DF 72/2021: Inclusión educativa y DUA';

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (Array.isArray(pdfAttachments)) {
        for (const pdf of pdfAttachments.slice(0, 3)) {
          if (pdf?.base64) {
            parts.push({
              inlineData: {
                mimeType: 'application/pdf',
                data: String(pdf.base64),
              },
            });
          }
        }
      }

      const sourceSections: string[] = [];
      if (typeof jsonBaseText === 'string' && jsonBaseText.trim()) {
        sourceSections.push(
          `[CONTENIDO BASE DEL TEMARIO JSON]\n${jsonBaseText.trim().slice(0, 45000)}`
        );
      }
      if (Array.isArray(textSources)) {
        for (const src of textSources.slice(0, 4)) {
          if (src?.content && String(src.content).trim()) {
            sourceSections.push(
              `[ARCHIVO ADJUNTO: ${String(src.fileName ?? 'Fuente')}]\n${String(src.content).trim().slice(0, 25000)}`
            );
          }
        }
      }

      if (sourceSections.length > 0) {
        parts.push({
          text: `FUENTES DOCUMENTALES APORTADAS POR EL OPOSITOR:\n\n${sourceSections.join('\n\n')}`,
        });
      }

      const prompt = `Actúa como preparador y catedrático especialista en las oposiciones de Secundaria de Geografía e Historia en la Comunidad Foral de Navarra.
Redacta un desarrollo académico completo, riguroso y listo para el examen escrito (~750 palabras en total entre las Cajas 1, 2 y 3) para el siguiente tema oficial:

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}
ESPECIALIDAD: Geografía e Historia (Educación Secundaria · Comunidad Foral de Navarra)

NORMATIVA FORAL DE NAVARRA ACTIVA (debes integrarla con precisión en el encuadre y la trasposición didáctica):
${normativaLines}

INSTRUCCIONES DE FORMATO Y CONTENIDO PARA LAS 4 CAJAS:
- Usa HTML limpio y válido compatible con editor enriquecido (<p>, <h3>, <strong>, <ul>, <li>) en caja1, caja2 y caja3. No uses Markdown (** ni ##), usa solo HTML limpio.
1. caja1 (Caja 1 - Introducción, ~110 palabras): Justificación epistemológica, historiográfica o geográfica del tema y encuadre curricular en la LOMLOE y el Decreto Foral 67/2022 de Navarra, redactada con enfoque reutilizable para el bloque "${block ?? 'Geografía e Historia'}".
2. caja2 (Caja 2 - Desarrollo y Núcleo Científico, ~490 palabras): Exposición científica rigurosa estructurada en epígrafes numerados claros (<h3>1. ...</h3>, <p>...</p>, <ul><li>...</li></ul>) sintetizando con fidelidad y profundidad las fuentes adjuntas (contenido JSON y/o PDFs subidos) y añadiendo rigor académico de nivel oposición.
3. caja3 (Caja 3 - Conclusión y Trasposición Didáctica en Navarra, ~130 palabras): Síntesis de cierre y aplicación práctica al aula navarra mediante una Situación de Aprendizaje competencial (DF 67/2022), criterios de evaluación formativa (OF 64/2022) y medidas de inclusión y Diseño Universal para el Aprendizaje (DF 72/2021).
4. caja4 (Caja 4 - Reglas Mnemotécnicas): 2 o 3 reglas mnemotécnicas, acrónimos o esquemas mentales de emergencia muy útiles para recordar la estructura del tema durante el examen.
5. aulaApplication y tribunalTip: Una propuesta breve de Situación de Aprendizaje en Navarra y un consejo breve de 1 frase para destacar ante el tribunal.`;

      parts.push({ text: prompt });

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              caja1: {
                type: Type.STRING,
                description: 'Caja 1: Introducción fija y marco curricular en HTML limpio.',
              },
              caja2: {
                type: Type.STRING,
                description: 'Caja 2: Desarrollo científico por epígrafes en HTML limpio.',
              },
              caja3: {
                type: Type.STRING,
                description: 'Caja 3: Conclusión y trasposición didáctica en Navarra en HTML limpio.',
              },
              caja4: {
                type: Type.ARRAY,
                description: 'Caja 4: Reglas mnemotécnicas clave para el examen.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['title', 'detail'],
                },
              },
              aulaApplication: {
                type: Type.STRING,
                description: 'Resumen de 1 frase de la Situación de Aprendizaje en Navarra.',
              },
              tribunalTip: {
                type: Type.STRING,
                description: 'Consejo breve para destacar ante el tribunal foral.',
              },
            },
            required: ['caja1', 'caja2', 'caja3', 'caja4', 'aulaApplication', 'tribunalTip'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{
        caja1?: string;
        caja2?: string;
        caja3?: string;
        caja4?: Array<{ title: string; detail: string }>;
        intro?: string;
        body?: string;
        conclusion?: string;
        mnemonics?: Array<{ title: string; detail: string }>;
        aulaApplication?: string;
        tribunalTip?: string;
      }>(response.text);

      res.json({
        caja1: String(parsed.caja1 ?? parsed.intro ?? ''),
        caja2: String(parsed.caja2 ?? parsed.body ?? ''),
        caja3: String(parsed.caja3 ?? parsed.conclusion ?? ''),
        caja4: Array.isArray(parsed.caja4)
          ? parsed.caja4
          : Array.isArray(parsed.mnemonics)
            ? parsed.mnemonics
            : [],
        aulaApplication: String(parsed.aulaApplication ?? ''),
        tribunalTip: String(parsed.tribunalTip ?? ''),
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Error al generar el desarrollo completo del tema con Gemini.';
      console.error('Error in /api/gemini/overwrite-topic-ai:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/summarize-content-ai', async (req, res) => {
    try {
      const {
        topicNumber,
        topicTitle,
        block,
        intro,
        body,
        conclusion,
        mnemonics,
        normativaDetails,
      } = req.body ?? {};

      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema para resumir.' });
        return;
      }

      const ai = getAiClient();
      const normativaLines = Array.isArray(normativaDetails) && normativaDetails.length > 0
        ? normativaDetails
            .map(
              (n: { code?: string; title?: string; quote?: string }) =>
                `- ${n.code ?? ''}${n.title ? ` (${n.title})` : ''}: ${n.quote ?? ''}`
            )
            .join('\n')
        : '- DF 67/2022: Currículo ESO en la Comunidad Foral de Navarra\n- OF 64/2022: Evaluación continua y formativa\n- DF 72/2021: Inclusión educativa y DUA';

      const mnemonicsText = Array.isArray(mnemonics) && mnemonics.length > 0
        ? mnemonics.map((m: { title?: string; detail?: string }) => `- ${m.title ?? ''}: ${m.detail ?? ''}`).join('\n')
        : '(sin mnemotecnias previas)';

      const prompt = `Actúa como preparador especialista en las oposiciones de Geografía e Historia (Educación Secundaria · Comunidad Foral de Navarra).
Lee el contenido completo actual de las Cajas 1 a 4 junto con la Normativa Foral vinculada y genera una VERSIÓN CONDENSADA de examen perfectamente equilibrada entre **650 y 750 palabras** en total (entre caja1 + caja2 + caja3) para escribir en 2 caras A4.

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}

NORMATIVA FORAL VINCULADA:
${normativaLines}

CONTENIDO ACTUAL A CONDENSAR:
[CAJA 1 - INTRODUCCIÓN]
${String(intro ?? '').slice(0, 15000)}

[CAJA 2 - DESARROLLO]
${String(body ?? '').slice(0, 55000)}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA]
${String(conclusion ?? '').slice(0, 15000)}

[CAJA 4 - MNEMOTECNIAS]
${mnemonicsText}

REQUISITOS ESTRICTOS:
- Conserva todos los conceptos históricos/geográficos clave, fechas, autores, procesos y las referencias exactas a Navarra y su normativa foral activa (DF 67/2022, OF 64/2022, DF 72/2021 y demás normas activas).
- Ajusta la extensión total (caja1 + caja2 + caja3) estrictamente entre 650 y 750 palabras:
  1. caja1 (~100-115 palabras) en HTML limpio (<p>, <strong>).
  2. caja2 (~430-500 palabras) en HTML limpio (<h3>, <p>, <ul>, <li>) con epígrafes muy claros y densidad académica.
  3. caja3 (~110-135 palabras) en HTML limpio con Situación de Aprendizaje en Navarra, evaluación OF 64/2022 y DUA DF 72/2021.
  4. caja4: 2-3 reglas mnemotécnicas ultra sintéticas para recordar este resumen.
  5. resumenFicha: síntesis ejecutiva en 3-4 líneas de los puntos esenciales retenidos en la condensación.
- No uses Markdown (** ni ##) dentro de caja1, caja2 ni caja3; usa únicamente HTML limpio.`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              caja1: { type: Type.STRING, description: 'Caja 1 condensada en HTML limpio (~100-115 palabras).' },
              caja2: { type: Type.STRING, description: 'Caja 2 condensada en HTML limpio (~430-500 palabras).' },
              caja3: { type: Type.STRING, description: 'Caja 3 condensada en HTML limpio (~110-135 palabras).' },
              caja4: {
                type: Type.ARRAY,
                description: 'Caja 4: Reglas mnemotécnicas clave.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['title', 'detail'],
                },
              },
              resumenFicha: {
                type: Type.STRING,
                description: 'Resumen ejecutivo breve de qué se ha condensado y cómo encaja con la normativa foral.',
              },
            },
            required: ['caja1', 'caja2', 'caja3', 'caja4', 'resumenFicha'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{
        caja1?: string;
        caja2?: string;
        caja3?: string;
        caja4?: Array<{ title: string; detail: string }>;
        resumenFicha?: string;
      }>(response.text);

      res.json({
        caja1: String(parsed.caja1 ?? ''),
        caja2: String(parsed.caja2 ?? ''),
        caja3: String(parsed.caja3 ?? ''),
        caja4: Array.isArray(parsed.caja4) ? parsed.caja4 : [],
        resumenFicha: String(parsed.resumenFicha ?? ''),
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Error al condensar el contenido del tema con Gemini.';
      console.error('Error in /api/gemini/summarize-content-ai:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/audit-normativa', async (req, res) => {
    try {
      const {
        topicNumber,
        topicTitle,
        block,
        versionLabel,
        intro,
        body,
        conclusion,
        activeNormativas,
        uploadedLawTexts,
        uploadedLawPdfs,
      } = req.body ?? {};

      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema para auditar.' });
        return;
      }

      const ai = getAiClient();
      const normativaListText =
        Array.isArray(activeNormativas) && activeNormativas.length > 0
          ? activeNormativas
              .map(
                (n: { code?: string; title?: string; description?: string; quote?: string }) =>
                  `- ${n.code ?? ''} (${n.title ?? ''}): ${n.description ?? ''} | Cita clave: ${n.quote ?? ''}`
              )
              .join('\n')
          : '- Decreto Foral 67/2022 (Currículo Secundaria CFN)\n- Orden Foral 64/2022 (Evaluación CFN)\n- Decreto Foral 72/2021 (Inclusión y DUA)';

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (Array.isArray(uploadedLawPdfs)) {
        for (const pdf of uploadedLawPdfs.slice(0, 2)) {
          if (pdf?.base64) {
            parts.push({
              inlineData: {
                mimeType: 'application/pdf',
                data: String(pdf.base64),
              },
            });
          }
        }
      }

      if (Array.isArray(uploadedLawTexts) && uploadedLawTexts.length > 0) {
        const docsText = uploadedLawTexts
          .slice(0, 4)
          .map(
            (d: { fileName?: string; content?: string }) =>
              `[NORMA SUBIDA: ${String(d.fileName ?? 'Ley')}]\n${String(d.content ?? '').slice(0, 20000)}`
          )
          .join('\n\n');
        if (docsText.trim()) {
          parts.push({
            text: `DOCUMENTOS NORMATIVOS SUBIDOS Y ACTIVOS EN DIAGNÓSTICO:\n${docsText}`,
          });
        }
      }

      const prompt = `Actúa como inspector de educación y presidente de tribunal de oposiciones de Geografía e Historia (Educación Secundaria) en la Comunidad Foral de Navarra.
Audita rigurosamente la siguiente versión de un tema comparándola directamente con la Normativa Foral de Navarra cargada y activa en 1. Diagnóstico.

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}
VERSIÓN AUDITADA: ${versionLabel ?? 'Borrador actual'}

NORMATIVA FORAL ACTIVA EN 1. DIAGNÓSTICO:
${normativaListText}

TEXTO DEL BORRADOR A AUDITAR:
[CAJA 1 - INTRODUCCIÓN]
${intro ?? '(vacía)'}

[CAJA 2 - DESARROLLO]
${body ?? '(vacía)'}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA]
${conclusion ?? '(vacía)'}

INSTRUCCIONES DE AUDITORÍA:
1. "normativaBienAplicada": Enumera entre 2 y 4 puntos concretos sobre qué decretos, órdenes forales, artículos o conceptos curriculares de Navarra ya aparecen correctamente citados o integrados en este borrador (si falta mención, indícalo con honestidad destacando lo único aprovechable).
2. "carenciasNormativas": Enumera entre 2 y 4 carencias o mejoras normativas concretas respecto a las leyes activas (DF 67/2022, OF 64/2022, DF 72/2021 y cualquier otra ley activa en la lista), adaptadas específicamente al bloque temático "${block ?? 'Geografía e Historia'}" (por ejemplo: en Geografía, saberes de territorio/sostenibilidad y LF 14/2020 o SITNA si procede; en Historia, memoria democrática, patrimonio foral y pensamiento histórico; en Historia del Arte, patrimonio artístico navarro y Situaciones de Aprendizaje).
3. "propuestaParaInsertar": Redacta UN párrafo completo (90-140 palabras) con rigor académico de nivel oposición, listo para insertar en el tema, citando con precisión los artículos y decretos forales de Navarra pertinentes (ej. Art. 8 del Decreto Foral 67/2022, Art. 5 de la Orden Foral 64/2022, Decreto Foral 72/2021 sobre DUA/CREENA, etc.) contextualizado en el bloque "${block ?? 'Geografía e Historia'}". Devuelve texto limpio sin Markdown (** ni #).
4. "targetBox": Indica la caja más idónea para insertar ese párrafo: "conclusion" (si refuerza la trasposición didáctica, Situación de Aprendizaje, evaluación OF 64/2022 y DUA DF 72/2021), "intro" (si refuerza el encuadre curricular inicial DF 67/2022) o "body" (si añade contextualización normativa/territorial foral al núcleo del tema).`;

      parts.push({ text: prompt });

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              normativaBienAplicada: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Leyes, artículos o conceptos curriculares de Navarra ya bien aplicados.',
              },
              carenciasNormativas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Carencias o mejoras normativas según el bloque del tema.',
              },
              propuestaParaInsertar: {
                type: Type.STRING,
                description: 'Párrafo académico con citas exactas forales de Navarra listo para insertar.',
              },
              targetBox: {
                type: Type.STRING,
                description: 'Caja recomendada: intro, body o conclusion.',
              },
            },
            required: [
              'normativaBienAplicada',
              'carenciasNormativas',
              'propuestaParaInsertar',
              'targetBox',
            ],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{
        normativaBienAplicada?: string[];
        carenciasNormativas?: string[];
        propuestaParaInsertar?: string;
        targetBox?: string;
      }>(response.text);

      const normalizedBox =
        parsed.targetBox === 'intro' || parsed.targetBox === 'body' || parsed.targetBox === 'conclusion'
          ? parsed.targetBox
          : 'conclusion';

      res.json({
        auditedVersionLabel: String(versionLabel ?? 'Borrador actual'),
        normativaBienAplicada: Array.isArray(parsed.normativaBienAplicada)
          ? parsed.normativaBienAplicada
          : [],
        carenciasNormativas: Array.isArray(parsed.carenciasNormativas)
          ? parsed.carenciasNormativas
          : [],
        propuestaParaInsertar: String(parsed.propuestaParaInsertar ?? ''),
        targetBox: normalizedBox,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Error al auditar el borrador frente a la normativa foral.';
      console.error('Error in /api/gemini/audit-normativa:', message);
      res.status(500).json({ error: message });
    }
  });

  function extractTextFromPdfBuffer(buf: Buffer): string {
    const rawLatin = buf.toString('latin1');
    const chunks: string[] = [];

    const extractPdfOperators = (textStream: string) => {
      // Extract text inside (...) before Tj or inside [...] TJ
      const tjMatches = textStream.match(/\((?:\\.|[^\\()])*\)\s*Tj/g) ?? [];
      for (const m of tjMatches) {
        const inner = m.slice(1, m.lastIndexOf(')'));
        chunks.push(
          inner
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '\n')
            .replace(/\\\(/g, '(')
            .replace(/\\\)/g, ')')
            .replace(/\\\\/g, '\\')
        );
      }
      const tjArrayMatches = textStream.match(/\[(?:[^\[\]]|\((?:\\.|[^\\()])*\))*\]\s*TJ/g) ?? [];
      for (const arr of tjArrayMatches) {
        const parts = arr.match(/\((?:\\.|[^\\()])*\)/g) ?? [];
        const joined = parts
          .map((p) =>
            p
              .slice(1, -1)
              .replace(/\\\(/g, '(')
              .replace(/\\\)/g, ')')
              .replace(/\\\\/g, '\\')
          )
          .join('');
        if (joined.trim()) chunks.push(joined);
      }
    };

    // Scan PDF streams and decompress FlateDecode streams
    let cursor = 0;
    while (cursor < rawLatin.length) {
      const streamStart = rawLatin.indexOf('stream', cursor);
      if (streamStart === -1) break;
      const streamEnd = rawLatin.indexOf('endstream', streamStart + 6);
      if (streamEnd === -1) break;

      let dataStart = streamStart + 6;
      if (rawLatin[dataStart] === '\r' && rawLatin[dataStart + 1] === '\n') dataStart += 2;
      else if (rawLatin[dataStart] === '\n' || rawLatin[dataStart] === '\r') dataStart += 1;

      const sliceBuf = buf.subarray(dataStart, streamEnd);
      try {
        const inflated = zlib.inflateSync(sliceBuf);
        extractPdfOperators(inflated.toString('latin1'));
      } catch {
        try {
          const inflatedRaw = zlib.inflateRawSync(sliceBuf);
          extractPdfOperators(inflatedRaw.toString('latin1'));
        } catch {
          extractPdfOperators(sliceBuf.toString('latin1'));
        }
      }
      cursor = streamEnd + 9;
    }

    if (chunks.length === 0) {
      extractPdfOperators(rawLatin);
    }

    return chunks
      .join('\n')
      .replace(/[^\x20-\x7E\xA0-\xFF\n\r]/g, ' ')
      .replace(/\s+\n/g, '\n')
      .trim();
  }

  function parseTopicsFromLines(rawText: string) {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length >= 4 && l.length <= 240);

    let currentBlock = 'Geografía e Historia (Temario Subido)';

    const seen = new Set<string>();
    const topics: Array<{ number: string; title: string; block: string }> = [];

    for (const line of lines) {
      const blockMatch = line.match(
        /^(?:BLOQUE|MÓDULO|MODULO|ÁREA|AREA|PARTE|UNIDAD(?:\s+TEMÁTICA)?)\s*(?:[IVXLCDM\d]+)?\s*[:.\-–—]?\s*(.+)$/i
      );
      if (blockMatch && blockMatch[1] && blockMatch[1].trim().length >= 3 && blockMatch[1].trim().length <= 90 && !/^tema\s+\d+/i.test(line)) {
        currentBlock = blockMatch[1].trim().replace(/[.:]+$/, '');
        continue;
      }

      const temaMatch = line.match(
        /^(?:TEMA|Tema|T\.|U\.?D\.?)\s*(\d{1,3})\s*(?:[.:°º\-–—)]+|\s+)\s*(.+)$/i
      );
      if (temaMatch) {
        const rawNum = parseInt(temaMatch[1], 10);
        if (rawNum >= 1 && rawNum <= 150) {
          const num = String(rawNum).padStart(2, '0');
          const title = temaMatch[2].trim().replace(/\s*\.{3,}\s*\d*$/, '');
          if (title.length >= 4 && !seen.has(num)) {
            seen.add(num);
            topics.push({ number: num, title, block: currentBlock });
          }
        }
        continue;
      }

      const numberedMatch = line.match(/^(\d{1,3})\s*(?:\.\-|\.-|\.|[\-–—)])\s+([A-ZÁÉÍÓÚÑa-záéíóúñ].{4,})$/);
      if (numberedMatch) {
        const rawNum = parseInt(numberedMatch[1], 10);
        if (rawNum >= 1 && rawNum <= 120) {
          const num = String(rawNum).padStart(2, '0');
          const title = numberedMatch[2].trim().replace(/\s*\.{3,}\s*\d*$/, '');
          if (title.length >= 5 && !seen.has(num)) {
            seen.add(num);
            topics.push({ number: num, title, block: currentBlock });
          }
        }
      }
    }

    topics.sort((a, b) => Number(a.number) - Number(b.number));
    return topics;
  }

  app.post('/api/extract-syllabus-titles', async (req, res) => {
    try {
      const { pdfBase64, fileName, specialty } = req.body ?? {};
      if (!pdfBase64) {
        res.status(400).json({ error: 'Falta el contenido PDF.' });
        return;
      }

      const buf = Buffer.from(String(pdfBase64), 'base64');
      const rawText = extractTextFromPdfBuffer(buf);
      let topics = parseTopicsFromLines(rawText);

      if (topics.length < 3 && process.env.GEMINI_API_KEY) {
        try {
          const ai = getAiClient();
          const response = await generateContentWithRetry(ai, {
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: String(pdfBase64),
                  },
                },
                {
                  text: `Extrae la lista completa de temas y sus bloques temáticos del temario oficial contenido en el PDF "${fileName ?? 'Temario.pdf'}" para la especialidad "${specialty ?? 'Oposiciones'}". Devuelve cada tema con número de 2 dígitos, título limpio y nombre del bloque temático al que pertenece.`,
                },
              ],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  topics: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        number: { type: Type.STRING },
                        title: { type: Type.STRING },
                        block: { type: Type.STRING },
                      },
                      required: ['number', 'title', 'block'],
                    },
                  },
                },
                required: ['topics'],
              },
            },
          });
          const parsed = parseCleanGeminiJson<{
            topics?: Array<{ number: string; title: string; block: string }>;
          }>(response.text);
          if (Array.isArray(parsed.topics) && parsed.topics.length > 0) {
            topics = parsed.topics.map((t, idx) => ({
              number: String(t.number || idx + 1).replace(/\D/g, '').padStart(2, '0'),
              title: String(t.title || '').trim(),
              block: String(t.block || 'Bloque General').trim(),
            }));
          }
        } catch {
          // Graceful fallback to locally parsed text if Gemini quota or API unavailable
        }
      }

      res.json({
        topics,
        rawText: rawText.slice(0, 15000),
        epigraphs: topics.slice(0, 5).map((t) => `Tema ${t.number}: ${t.title}`),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error extrayendo títulos del PDF.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/extract-pdf-snippet', (req, res) => {
    try {
      const { pdfBase64 } = req.body ?? {};
      if (!pdfBase64) {
        res.status(400).json({ error: 'Falta el contenido PDF.' });
        return;
      }
      const buf = Buffer.from(String(pdfBase64), 'base64');
      const rawText = extractTextFromPdfBuffer(buf);
      const snippet = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 15)
        .slice(0, 3)
        .join(' ')
        .slice(0, 220);
      res.json({ snippet });
    } catch {
      res.json({ snippet: '' });
    }
  });

  // Garantizar que cualquier ruta /api/* inexistente o error de payload devuelva siempre JSON y nunca HTML <!doctype>
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta API no encontrada.' });
  });

  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? ((err as { status: number }).status)
          : 500;
      const message =
        err instanceof Error
          ? err.message
          : 'Error interno al procesar la petición API.';
      res.status(status).json({ error: message });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpoNavarra Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
