import 'dotenv/config';
import express from 'express';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';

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
  if (err && typeof err === 'object') {
    const rec = err as { status?: unknown; code?: unknown; statusCode?: unknown };
    if (
      rec.status === 503 ||
      rec.status === 429 ||
      rec.code === 503 ||
      rec.code === 429 ||
      rec.statusCode === 503 ||
      rec.statusCode === 429
    ) {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|too many requests|service unavailable/i.test(
    msg
  );
}

interface RetryOptions {
  retryDelaysMs?: number[];
  fallbackModel?: string;
}

function sanitizeConfigForModel(
  config: GenerateContentParameters['config'],
  model: string
): GenerateContentParameters['config'] {
  if (!config) return config;
  const isGemini3Or4 = /^gemini-[34]/.test(model);
  if (isGemini3Or4) return config;
  const rest = { ...config };
  delete rest.thinkingConfig;
  return rest;
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'> & { model?: string },
  options?: RetryOptions
): Promise<GenerateContentResponse> {
  const primaryModel = params.model ?? 'gemini-4-hydrogen';
  const fallbackModel = options?.fallbackModel ?? 'gemini-3.1-flash-lite';
  const retryDelaysMs = options?.retryDelaysMs ?? [600, 1200];

  const attemptPlan: Array<{ model: string; delayAfterFailMs: number }> = [];
  for (const delay of retryDelaysMs) {
    attemptPlan.push({ model: primaryModel, delayAfterFailMs: delay });
  }
  if (fallbackModel && fallbackModel !== primaryModel) {
    attemptPlan.push({ model: fallbackModel, delayAfterFailMs: 2000 });
    attemptPlan.push({ model: fallbackModel, delayAfterFailMs: 0 });
  } else {
    attemptPlan.push({ model: primaryModel, delayAfterFailMs: 0 });
  }

  let lastError: unknown;
  for (let i = 0; i < attemptPlan.length; i += 1) {
    const { model, delayAfterFailMs } = attemptPlan[i];
    try {
      return await ai.models.generateContent({
        ...params,
        model,
        config: sanitizeConfigForModel(params.config, model),
      });
    } catch (err: unknown) {
      lastError = err;
      const isLast = i === attemptPlan.length - 1;
      if (!isRetryableGeminiError(err) || isLast) {
        throw err;
      }
      if (delayAfterFailMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayAfterFailMs));
      }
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

  function convertMarkdownToBasicHtml(text: string): string {
    return text
      .replace(/^#{1,4}\s+(.+)$/gm, '<h3>$1</h3>')
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  }

  function normalizeFullRichHtml(raw: unknown): string {
    let text = String(raw ?? '').trim();
    if (!text) return '';

    text = convertMarkdownToBasicHtml(text);

    if (/<(p|h1|h2|h3|ul|ol|li|div)\b/i.test(text)) {
      return text;
    }

    const lines = text.split(/\r?\n/);
    const outParts: string[] = [];
    let bulletBuf: string[] = [];

    const flushBullets = () => {
      if (bulletBuf.length > 0) {
        outParts.push(`<ul>${bulletBuf.map((b) => `<li>${b}</li>`).join('')}</ul>`);
        bulletBuf = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushBullets();
        continue;
      }
      const bulletMatch = line.match(/^(?:[*•\-–—]|\d+[.)])\s+(.+)$/);
      if (bulletMatch) {
        bulletBuf.push(bulletMatch[1].trim());
      } else if (/^<h[1-6]\b/i.test(line)) {
        flushBullets();
        outParts.push(line);
      } else {
        flushBullets();
        outParts.push(`<p>${line}</p>`);
      }
    }
    flushBullets();

    return outParts.join('');
  }

  function normalizeBoxBulletsToHtml(raw: unknown): string {
    let text = String(raw ?? '').trim();
    if (!text) return '';

    text = convertMarkdownToBasicHtml(text);

    if (/<(ul|ol|li)\b/i.test(text)) {
      return text;
    }

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const outParts: string[] = [];
    let bulletBuf: string[] = [];

    const flushBullets = () => {
      if (bulletBuf.length > 0) {
        outParts.push(`<ul>${bulletBuf.map((b) => `<li>${b}</li>`).join('')}</ul>`);
        bulletBuf = [];
      }
    };

    for (const line of lines) {
      const bulletMatch = line.match(/^(?:[*•\-–—]|\d+[.)])\s+(.+)$/);
      if (bulletMatch) {
        bulletBuf.push(bulletMatch[1].trim());
      } else if (/^<h[1-6]\b/i.test(line)) {
        flushBullets();
        outParts.push(line);
      } else if (/^<p\b/i.test(line)) {
        flushBullets();
        outParts.push(line);
      } else {
        bulletBuf.push(line);
      }
    }
    flushBullets();

    return outParts.join('');
  }

  app.post('/api/gemini/summarize-topic-pdf', async (req, res) => {
    try {
      const { fileName, pdfBase64, plainText, specialty, normativaList, fallbackNumber, existingBlocks, mode } = req.body ?? {};
      if (!pdfBase64 && !plainText) {
        res.status(400).json({ error: 'Falta el contenido del PDF o documento para procesar.' });
        return;
      }

      const isFullMode = mode === 'full';
      const ai = getAiClient();
      const normativaStr =
        Array.isArray(normativaList) && normativaList.length > 0
          ? normativaList.join(', ')
          : 'Decreto Foral 67/2022, Orden Foral 64/2022, Decreto Foral 72/2021';
      const blocksStr =
        Array.isArray(existingBlocks) && existingBlocks.length > 0
          ? existingBlocks.join(', ')
          : 'Geografía, Historia, Historia del Arte, Mundo Actual y Sociedad';

      const instruction = isFullMode
        ? `Actúa como especialista en estructuración documental de temarios oficiales para las oposiciones de "${specialty ?? 'Geografía e Historia (AGEH)'}".
Analiza el documento adjunto ("${fileName ?? 'Tema.pdf'}") y VUELCA SU CONTENIDO ÍNTEGRO Y COMPLETO en las cajas de estudio siguiendo estas REGLAS ESTRICTAS:

1. PROHIBIDO RESUMIR O RECORTAR CONTENIDO:
- Debes conservar EL 100% DEL CONTENIDO ÍNTEGRO del documento: todos los epígrafes, subapartados, párrafos completos, definiciones, clasificaciones, autores, fechas, cifras, ejemplos, apartados didácticos y bibliografía tal como aparecen en el PDF.
- NO sintetices, NO abrevies ni elimines explicaciones; el objetivo es tener el texto completo del PDF dentro del editor para que el opositor pueda trabajarlo o resumirlo después.
- Limpia únicamente saltos de línea cortados, numeración de página suelta o encabezados/pies repetitivos de maquetación.

2. DISTRIBUCIÓN DEL CONTENIDO ÍNTEGRO EN LAS CAJAS:
- intro (Caja 1 · Fundamentos, introducción y marco inicial): Vuelca íntegros los apartados iniciales del documento (introducción, definiciones base, antecedentes, evolución histórica o marco teórico tal como aparecen en el PDF).
- body (Caja 2 · Desarrollo completo): Vuelca íntegros TODOS los epígrafes centrales, subapartados, tipologías, procesos, modelos y análisis del documento sin omitir ni resumir ningún párrafo.
- conclusion (Caja 3 · Cierre, impacto, didáctica y bibliografía): Vuelca íntegros los apartados finales del documento (consecuencias, situación actual, problemáticas, políticas de gestión, conclusión, aplicación didáctica/TIC y bibliografía si constan en el PDF).
- mnemonics (Caja 4 · Esquema mnemotécnico de apoyo): 2 o 3 acrónimos o reglas breves construidas fielmente a partir de los epígrafes y datos del documento.

3. FORMATO HTML LIMPIO:
- Redacta intro, body y conclusion en HTML limpio compatible con editor enriquecido usando <h3> para epígrafes/subapartados, <p> para párrafos completos, <ul>/<li> para enumeraciones del documento y <strong> para títulos o términos destacados.
- NO uses Markdown (** ni ## ni *), usa únicamente etiquetas HTML limpias.

4. FIDELIDAD ABSOLUTA Y METADATOS:
- Utiliza exclusivamente la información presente en el documento adjunto, sin inventar texto externo.
- topicNumber: número del tema en 2 dígitos extraído del documento o nombre de archivo (si no aparece, usa "${fallbackNumber ?? '01'}").
- topicTitle: título oficial limpio del tema según el documento.
- block: asigna uno de estos bloques cuando encaje (${blocksStr}) o el bloque temático correspondiente.
- normativaCode: referencia curricular/normativa citada en el documento (o en su defecto "${normativaStr.split(',')[0]?.trim() || 'DF 67/2022'}").
- aulaApplication: aplicación didáctica o recurso de aula mencionado en el documento (si aparece en el texto).
- tribunalTip: consejo práctico de 1 frase basado en los datos clave del documento.`
        : `Actúa como especialista en didáctica y síntesis de contenidos para las oposiciones de "${specialty ?? 'Geografía e Historia (AGEH)'}".
Analiza íntegramente el documento adjunto ("${fileName ?? 'Tema.pdf'}") y transforma todo su contenido en las cajas de estudio respetando estas REGLAS ESTRICTAS:

1. DISTRIBUCIÓN TEMÁTICA EN LAS 3 CAJAS PRINCIPALES + CAJA 4:
- intro (Caja 1 · Fundamentos, origen y evolución): Conceptos iniciales, definiciones base, antecedentes, evolución histórica o marco teórico del tema presentes en el documento.
- body (Caja 2 · Desarrollo central, tipologías y procesos): Núcleo principal del tema, clasificaciones, factores, dinámicas, estructuras, análisis regional o modelos explicativos presentes en el documento.
- conclusion (Caja 3 · Impacto, aplicaciones, problemática o didáctica): Consecuencias, situación actual, interacción humana o socioeconómica, problemáticas vigentes, políticas de gestión o recursos didácticos/TIC/curriculares que figuren en el documento.
- mnemonics (Caja 4 · Reglas mnemotécnicas): 2 o 3 acrónimos o reglas mnemotécnicas breves construidas exclusivamente a partir de los datos, cifras o secuencias del documento.

2. FORMATO DE VIÑETAS Y REDACCIÓN:
- Redacta intro, body y conclusion exclusivamente en HTML limpio compatible con editor enriquecido usando listas con viñetas:
  <ul><li><strong>Término, autor, fecha o concepto clave:</strong> explicación breve, directa y sintética.</li></ul>
- Si conviene separar subtemas dentro de una caja, puedes usar subtítulos <h3>...</h3> seguidos de su <ul><li><strong>...</strong> ...</li></ul>.
- NO devuelvas Markdown (** ni *), usa siempre etiquetas HTML (<ul>, <li>, <strong>, <h3>).

3. FIDELIDAD ABSOLUTA AL PDF Y CONCRECIÓN DE OPOSICIÓN:
- Utiliza únicamente los datos, autores, teorías, fechas, cifras y ejemplos que aparecen en el documento adjunto. NO inventes ni añadas información externa que no esté en el PDF.
- Mantén un nivel de concreción alto, eliminando paja literaria y conservando todos los datos relevantes para un examen de oposición.

4. METADATOS DEL TEMA:
- topicNumber: número del tema en 2 dígitos extraído del documento o nombre de archivo (si no aparece, usa "${fallbackNumber ?? '01'}").
- topicTitle: título oficial limpio del tema según el documento.
- block: asigna uno de estos bloques cuando encaje (${blocksStr}) o el bloque temático correspondiente.
- normativaCode: referencia curricular/normativa citada en el documento (o en su defecto "${normativaStr.split(',')[0]?.trim() || 'DF 67/2022'}").
- aulaApplication: aplicación didáctica o recurso de aula mencionado en el documento (si aparece en el texto).
- tribunalTip: consejo práctico de 1 frase basado en los datos clave del documento.`;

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
          text: `CONTENIDO DEL DOCUMENTO:\n${String(plainText).slice(0, isFullMode ? 180000 : 80000)}`,
        });
      }
      parts.push({ text: instruction });

      const response = await generateContentWithRetry(
        ai,
        {
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            ...(isFullMode ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                topicNumber: { type: Type.STRING, description: 'Número del tema de 2 dígitos, ej. 06' },
                topicTitle: { type: Type.STRING, description: 'Título oficial limpio del tema según el PDF' },
                block: { type: Type.STRING, description: 'Bloque temático al que pertenece' },
                normativaCode: { type: Type.STRING, description: 'Referencia normativa principal del documento' },
                aulaApplication: { type: Type.STRING, description: 'Propuesta o recurso didáctico extraído del documento' },
                tribunalTip: { type: Type.STRING, description: 'Consejo breve de 1 frase para destacar en el examen' },
                intro: {
                  type: Type.STRING,
                  description: isFullMode
                    ? 'Caja 1 con el contenido íntegro inicial del documento en HTML limpio (<h3>, <p>, <ul>, <li>, <strong>).'
                    : 'Caja 1 (Fundamentos, origen y evolución) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
                },
                body: {
                  type: Type.STRING,
                  description: isFullMode
                    ? 'Caja 2 con todo el desarrollo central íntegro del documento en HTML limpio (<h3>, <p>, <ul>, <li>, <strong>) sin resumir.'
                    : 'Caja 2 (Desarrollo central, tipologías y procesos) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
                },
                conclusion: {
                  type: Type.STRING,
                  description: isFullMode
                    ? 'Caja 3 con el contenido íntegro de cierre, didáctica y bibliografía del documento en HTML limpio.'
                    : 'Caja 3 (Impacto, aplicaciones, problemática o didáctica) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
                },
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
        },
        {
          retryDelaysMs: [2000, 4000, 8000],
          fallbackModel: 'gemini-2.5-flash',
        }
      );

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      const normalizer = isFullMode ? normalizeFullRichHtml : normalizeBoxBulletsToHtml;
      res.json({
        ...parsed,
        intro: normalizer(parsed.intro),
        body: normalizer(parsed.body),
        conclusion: normalizer(parsed.conclusion),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al procesar el PDF con Gemini.';
      console.error('Error in /api/gemini/summarize-topic-pdf:', message);
      const status = isRetryableGeminiError(error) ? 503 : 500;
      res.status(status).json({ error: message, retryExhausted: true });
    }
  });

  app.post('/api/gemini/extract-pdf-box', async (req, res) => {
    try {
      const {
        box,
        fileName,
        pdfBase64,
        plainText,
        specialty,
        normativaList,
        fallbackNumber,
        existingBlocks,
      } = req.body ?? {};

      if (!pdfBase64 && !plainText) {
        res.status(400).json({ error: 'Falta el contenido del PDF o documento para procesar.' });
        return;
      }

      if (box !== 'intro' && box !== 'body' && box !== 'conclusion' && box !== 'mnemonics') {
        res.status(400).json({ error: 'Caja destino no válida.' });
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
          : 'Geografía, Historia, Historia del Arte, Mundo Actual y Sociedad';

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
          text: `CONTENIDO DEL DOCUMENTO:\n${String(plainText).slice(0, 180000)}`,
        });
      }

      if (box === 'mnemonics') {
        const prompt = `Actúa como especialista en didáctica de oposiciones para "${specialty ?? 'Geografía e Historia (AGEH)'}".
Analiza el documento adjunto ("${fileName ?? 'Tema.pdf'}") y genera exclusivamente los recursos mnemotécnicos y metadatos de apoyo:
- mnemonics (Caja 4): 2 o 3 acrónimos o reglas mnemotécnicas breves construidas fielmente a partir de los epígrafes, autores, fechas o datos reales del documento.
- aulaApplication: 1 frase de propuesta didáctica o recurso de aula basado en el contenido del documento y adaptado al currículo.
- tribunalTip: 1 frase con consejo práctico para destacar ante el tribunal usando los datos clave del documento.
- normativaCode: referencia normativa citada en el documento o "${normativaStr.split(',')[0]?.trim() || 'DF 67/2022'}".`;

        parts.push({ text: prompt });

        const response = await generateContentWithRetry(
          ai,
          {
            model: 'gemini-4-hydrogen',
            contents: { parts },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  normativaCode: { type: Type.STRING },
                  aulaApplication: { type: Type.STRING },
                  tribunalTip: { type: Type.STRING },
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
                required: ['normativaCode', 'aulaApplication', 'tribunalTip', 'mnemonics'],
              },
            },
          },
          {
            retryDelaysMs: [2000, 4000, 8000],
            fallbackModel: 'gemini-2.5-flash',
          }
        );

        const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
        res.json({
          box: 'mnemonics',
          normativaCode: String(parsed.normativaCode ?? ''),
          aulaApplication: String(parsed.aulaApplication ?? ''),
          tribunalTip: String(parsed.tribunalTip ?? ''),
          mnemonics: Array.isArray(parsed.mnemonics) ? parsed.mnemonics : [],
        });
        return;
      }

      let boxInstruction = '';
      if (box === 'intro') {
        boxInstruction = `Extrae y devuelve el texto literal, palabra por palabra y SIN RESUMIR NI MODIFICAR NADA, correspondiente únicamente al apartado de INTRODUCCIÓN del documento adjunto ("${fileName ?? 'Tema.pdf'}"): desde el inicio de la introducción hasta justo antes del epígrafe "1." (o si no existe numeración "1.", los apartados introductorios iniciales antes del núcleo central).
REGLAS ESTRICTAS:
- Copia el texto íntegramente, respetando el esquema inicial y todos sus párrafos completos.
- Elimina únicamente cabeceras repetidas de página (nombres de academia, webs, título repetido en el encabezado) y pies de página (copyright, ISBN, números de página).
- Formatea el resultado en HTML limpio compatible con editor enriquecido (<h3> para títulos, <p> para párrafos, <ul>/<li> para el esquema o listas, <strong> para destacados). No uses Markdown (** ni #).
- Devuelve también topicNumber (2 dígitos, respaldo "${fallbackNumber ?? '01'}"), topicTitle limpio, block (ej. ${blocksStr}) y normativaCode si figura.`;
      } else if (box === 'body') {
        boxInstruction = `Extrae y devuelve el texto literal, palabra por palabra y SIN RESUMIR NI OMITIR NADA, correspondiente únicamente a todo el DESARROLLO del documento adjunto ("${fileName ?? 'Tema.pdf'}"): desde el epígrafe "1." hasta el final del último epígrafe numerado, justo antes del apartado "CONCLUSIÓN" (o apartado de cierre/bibliografía si no hubiera título Conclusión).
REGLAS ESTRICTAS:
- Copia absolutamente todo el contenido íntegro: títulos de epígrafes, subepígrafes, viñetas y párrafos completos tal como aparecen en el PDF.
- Si un párrafo queda cortado por un salto de página, únelo para mantener su continuidad natural.
- Elimina únicamente cabeceras repetidas de página (nombres de academia, webs, título repetido arriba) y pies de página (copyright, ISBN, números de página).
- Formatea el resultado en HTML limpio compatible con editor enriquecido (<h3> para epígrafes y subepígrafes, <p> para párrafos, <ul>/<li> para listas, <strong> para destacados). No uses Markdown (** ni #).`;
      } else {
        boxInstruction = `Extrae y devuelve el texto literal, palabra por palabra y SIN RESUMIR NI MODIFICAR NADA, correspondiente únicamente al apartado de CONCLUSIÓN y BIBLIOGRAFÍA / WEBGRAFÍA (si aparece a continuación) del documento adjunto ("${fileName ?? 'Tema.pdf'}").
REGLAS ESTRICTAS:
- Copia el texto íntegramente tal como figura al final del tema, deteniéndote antes de los mapas conceptuales o esquemas visuales finales si los hubiera.
- Si un párrafo queda cortado por un salto de página, únelo para mantener su continuidad natural.
- Elimina únicamente cabeceras repetidas de página y pies de página (copyright, ISBN, números de página).
- Formatea el resultado en HTML limpio compatible con editor enriquecido (<h3> para CONCLUSIÓN y BIBLIOGRAFÍA Y WEBGRAFÍA, <p> para párrafos, <ul>/<li> para entradas bibliográficas o viñetas). No uses Markdown (** ni #).`;
      }

      parts.push({ text: boxInstruction });

      const schemaProps: Record<string, { type: Type; description: string }> = {
        content: {
          type: Type.STRING,
          description: 'Texto literal íntegro en HTML limpio para esta caja.',
        },
      };
      const requiredFields = ['content'];

      if (box === 'intro') {
        schemaProps.topicNumber = { type: Type.STRING, description: 'Número del tema de 2 dígitos.' };
        schemaProps.topicTitle = { type: Type.STRING, description: 'Título oficial limpio del tema.' };
        schemaProps.block = { type: Type.STRING, description: 'Bloque temático.' };
        schemaProps.normativaCode = { type: Type.STRING, description: 'Normativa citada si aparece.' };
        requiredFields.push('topicNumber', 'topicTitle', 'block', 'normativaCode');
      }

      const response = await generateContentWithRetry(
        ai,
        {
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: schemaProps,
              required: requiredFields,
            },
          },
        },
        {
          retryDelaysMs: [2000, 4000, 8000],
          fallbackModel: 'gemini-2.5-flash',
        }
      );

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      res.json({
        box,
        content: normalizeFullRichHtml(parsed.content),
        ...(box === 'intro'
          ? {
              topicNumber: String(parsed.topicNumber ?? fallbackNumber ?? ''),
              topicTitle: String(parsed.topicTitle ?? ''),
              block: String(parsed.block ?? ''),
              normativaCode: String(parsed.normativaCode ?? ''),
            }
          : {}),
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error al extraer la caja del PDF con Gemini.';
      console.error('Error in /api/gemini/extract-pdf-box:', message);
      const status = isRetryableGeminiError(error) ? 503 : 500;
      res.status(status).json({ error: message, retryExhausted: true });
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

      const prompt = `Actúa como especialista experto en didáctica y síntesis de contenidos para las oposiciones de Geografía e Historia (AGEH · Educación Secundaria · Comunidad Foral de Navarra).
Lee íntegramente el contenido completo actual de las Cajas 1 a 4 junto con la Normativa Foral vinculada y realiza una SÍNTESIS EXPERTA DE ESTUDIO Y EXAMEN equilibrada entre **650 y 750 palabras en total** (sumando caja1 + caja2 + caja3, óptima para 2 caras A4 de examen).

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}

NORMATIVA FORAL VINCULADA:
${normativaLines}

CONTENIDO COMPLETO ACTUAL A SINTETIZAR:
[CAJA 1 ACTUAL]
${String(intro ?? '').slice(0, 40000)}

[CAJA 2 ACTUAL]
${String(body ?? '').slice(0, 120000)}

[CAJA 3 ACTUAL]
${String(conclusion ?? '').slice(0, 40000)}

[CAJA 4 - MNEMOTECNIAS]
${mnemonicsText}

REGLAS ESTRICTAS DE SÍNTESIS EXPERTA:
1. DISTRIBUCIÓN TEMÁTICA EN LAS 3 CAJAS PRINCIPALES + CAJA 4:
- caja1 (Caja 1 · Fundamentos, origen y evolución, ~110-140 palabras): Extrae, sintetiza y agrupa los conceptos iniciales, definiciones base, antecedentes, evolución histórica o marco teórico presentes en el contenido cargado (incluyendo un breve encuadre LOMLOE / DF 67/2022 si aplica).
- caja2 (Caja 2 · Desarrollo central, tipologías y procesos, ~400-470 palabras): Extrae, sintetiza y agrupa el núcleo principal del tema, clasificaciones, factores, dinámicas, estructuras, análisis regional o modelos explicativos presentes en el contenido cargado.
- caja3 (Caja 3 · Impacto, aplicaciones, problemática o didáctica, ~120-150 palabras): Extrae, sintetiza y agrupa las consecuencias, situación actual, interacción humana/socioeconómica, problemáticas vigentes, políticas de gestión, recursos didácticos/TIC y su trasposición al aula en Navarra integrando la normativa foral activa (DF 67/2022, OF 64/2022, DF 72/2021 y demás normas vinculadas).
- caja4 (Caja 4 · Mnemotecnias): 2 o 3 acrónimos o reglas mnemotécnicas ultra sintéticas construidas a partir de los datos clave del tema.
- resumenFicha: síntesis ejecutiva en 3-4 líneas de los puntos esenciales retenidos y su encaje normativo.

2. FORMATO DE VIÑETAS CON NEGRITA Y ESTILO SINTÉTICO:
- Redacta caja1, caja2 y caja3 exclusivamente en HTML limpio compatible con editor enriquecido usando listas con viñetas siguiendo exactamente este patrón:
  <ul><li><strong>Término, autor, fecha o concepto clave:</strong> explicación breve, directa, precisa y sintética.</li></ul>
- Puedes agrupar bloques internos usando subtítulos claros <h3>...</h3> seguidos de su <ul><li><strong>...</strong> ...</li></ul>.
- NO uses Markdown (** ni ## ni *), usa únicamente etiquetas HTML limpias (<ul>, <li>, <strong>, <h3>).

3. FIDELIDAD ABSOLUTA Y CONCRECIÓN DE OPOSICIÓN:
- Utiliza exclusivamente los datos históricos/geográficos, autores, teorías, fechas, cifras y términos exactos que aparecen en el contenido cargado (más la normativa foral vinculada para la concreción en Navarra). NO inventes datos externos.
- Mantén máxima concreción y densidad académica, eliminando paja literaria y conservando todos los datos decisivos para destacar ante el tribunal.`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              caja1: {
                type: Type.STRING,
                description: 'Caja 1 (Fundamentos, origen y evolución) sintetizada en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
              },
              caja2: {
                type: Type.STRING,
                description: 'Caja 2 (Desarrollo central, tipologías y procesos) sintetizada en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
              },
              caja3: {
                type: Type.STRING,
                description: 'Caja 3 (Impacto, aplicaciones, problemática o didáctica y Navarra) sintetizada en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
              },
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
        caja1: normalizeBoxBulletsToHtml(parsed.caja1),
        caja2: normalizeBoxBulletsToHtml(parsed.caja2),
        caja3: normalizeBoxBulletsToHtml(parsed.caja3),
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

  app.post('/api/gemini/polish-dictation', async (req, res) => {
    try {
      const { rawText, contextLabel, topicNumber, topicTitle, block, asHtml } = req.body ?? {};
      const cleanedRaw = typeof rawText === 'string' ? rawText.trim() : '';
      if (!cleanedRaw) {
        res.status(400).json({ error: 'No se recibió texto dictado para redactar.' });
        return;
      }

      const ai = getAiClient();
      const formatRule =
        asHtml !== false
          ? 'Devuelve el texto redactado usando únicamente HTML limpio compatible con editor enriquecido (<p>, <strong>, <ul>, <li>, <h3> si corresponde). No uses Markdown (** ni ##) ni comentarios adicionales.'
          : 'Devuelve el texto redactado en prosa limpia sin etiquetas HTML ni Markdown.';

      const prompt = `Actúa como catedrático y preparador experto de oposiciones de Secundaria de Geografía e Historia en la Comunidad Foral de Navarra.
El opositor acaba de dictar en voz alta el siguiente fragmento en bruto para "${contextLabel ?? 'Editor del tema'}":

TEMA ${topicNumber ?? ''}: ${topicTitle ?? 'Tema de oposición de Geografía e Historia'}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}

TRANSCRIPCIÓN ORAL EN BRUTO:
"""
${cleanedRaw.slice(0, 20000)}
"""

INSTRUCCIONES ESTRICTAS:
1. Corrige toda la puntuación (comas, puntos, punto y coma, tildes y mayúsculas en nombres propios, épocas históricas, autores y leyes).
2. Elimina completamente muletillas orales ("eh", "este", "o sea", "bueno", "pues nada", "a ver", "digamos", "vale"), vacilaciones y repeticiones accidentales del habla.
3. Transforma el texto en prosa académica rigurosa, precisa y elegante de nivel oposición de Geografía e Historia, manteniendo TODAS las ideas, datos, fechas, conceptos, topónimos y referencias normativas dictadas por el opositor sin inventar contenido ajeno.
4. ${formatRule}`;

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              polishedText: {
                type: Type.STRING,
                description:
                  'Texto académico riguroso y bien puntuado resultante de depurar el dictado oral.',
              },
            },
            required: ['polishedText'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{ polishedText?: string }>(response.text);
      const polishedText = String(parsed.polishedText ?? '').trim();
      if (!polishedText) {
        res.status(500).json({ error: 'Gemini devolvió una redacción vacía.' });
        return;
      }
      res.json({ polishedText });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Error al redactar el dictado con Gemini.';
      console.error('Error in /api/gemini/polish-dictation:', message);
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
    app.use((req, res, next) => {
      if (req.method === 'GET' && (req.path === '/' || req.headers.accept?.includes('text/html'))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpoNavarra Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
