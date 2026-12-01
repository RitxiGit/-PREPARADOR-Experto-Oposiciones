import 'dotenv/config';
import express from 'express';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/gemini/feedback', async (req, res) => {
    try {
      const { topicNumber, topicTitle, specialty, intro, body, conclusion, normativaList } = req.body ?? {};
      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema para analizar.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Actúa como miembro experto de un tribunal de oposiciones docentes de Secundaria y FP en la Comunidad Foral de Navarra.
Evalúa el siguiente borrador de tema de oposición para la especialidad "${specialty ?? 'Secundaria'}":

TEMA ${topicNumber ?? ''}: ${topicTitle}
NORMATIVA FORAL VERIFICADA POR EL OPOSITOR: ${Array.isArray(normativaList) ? normativaList.join(', ') : 'DF 67/2022, OF 64/2022, DF 72/2021'}

[CAJA 1 - INTRODUCCIÓN]
${intro ?? ''}

[CAJA 2 - DESARROLLO]
${body ?? ''}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA EN NAVARRA]
${conclusion ?? ''}

Proporciona feedback conciso, riguroso y práctico en español adaptado a los criterios de corrección de Navarra (enfoque competencial LOMLOE/DF 67/2022, Situaciones de Aprendizaje, rigor científico y extensión óptima de ~750 palabras para examen escrito en 2 caras).`;

      const response = await ai.models.generateContent({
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

      const parsed = JSON.parse((response.text ?? '{}').trim());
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

      const response = await ai.models.generateContent({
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

      const parsed = JSON.parse((response.text ?? '{"mnemonics":[]}').trim());
      res.json(parsed);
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

      const response = await ai.models.generateContent({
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

      const parsed = JSON.parse((response.text ?? '{}').trim());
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

      const instruction = `Actúa como preparador experto de oposiciones de "${specialty ?? 'Secundaria y FP'}" en la Comunidad Foral de Navarra.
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

      const response = await ai.models.generateContent({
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

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al resumir el PDF con Gemini.';
      console.error('Error in /api/gemini/summarize-topic-pdf:', message);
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

  function parseTopicsFromLines(rawText: string, specialty: string) {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length >= 4 && l.length <= 240);

    let currentBlock =
      specialty === 'sistemas-informaticos'
        ? 'Sistemas y Redes (Temario Subido)'
        : 'Temario Oficial Subido';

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
      let topics = parseTopicsFromLines(rawText, String(specialty ?? 'geografia-historia'));

      if (topics.length < 3 && process.env.GEMINI_API_KEY) {
        try {
          const ai = getAiClient();
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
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
          const parsed = JSON.parse((response.text ?? '{"topics":[]}').trim()) as {
            topics?: Array<{ number: string; title: string; block: string }>;
          };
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
