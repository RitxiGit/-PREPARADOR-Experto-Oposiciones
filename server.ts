import 'dotenv/config';
import express from 'express';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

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
      rec.status === 504 ||
      rec.code === 503 ||
      rec.code === 429 ||
      rec.code === 504 ||
      rec.statusCode === 503 ||
      rec.statusCode === 429 ||
      rec.statusCode === 504
    ) {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|504|TIMEOUT|ETIMEDOUT|ECONNRESET|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|too many requests|service unavailable|tiempo de espera/i.test(
    msg
  );
}

interface RetryOptions {
  retryDelaysMs?: number[];
  fallbackModel?: string;
  primaryTimeoutMs?: number;
  fallbackTimeoutMs?: number;
}

function sanitizeConfigForModel(
  config: GenerateContentParameters['config'],
  model: string
): GenerateContentParameters['config'] {
  const isGemini3Or4 = /^gemini-[34]/.test(model);
  const rest = { ...(config ?? {}) };
  if (!isGemini3Or4) {
    delete rest.thinkingConfig;
  } else if (/^gemini-4-/.test(model) && !rest.thinkingConfig) {
    // Minimizar latencia en Gemini 4 para evitar timeouts de proxy HTTP (~60s)
    rest.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }
  if (/^gemini-4-/.test(model)) {
    delete rest.temperature;
    delete rest.topP;
    delete rest.topK;
    delete rest.candidateCount;
  }
  return rest;
}

const DEFAULT_AI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_FALLBACK_AI_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_RETRY_DELAYS_MS = [1200];
const DEFAULT_PRIMARY_TIMEOUT_MS = 16000;
const DEFAULT_FALLBACK_TIMEOUT_MS = 28000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT: ${label} excedió ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildCanonicalNormativaReference(
  customLines: string
): string {
  return `MARCO NORMATIVO OFICIAL DE REFERENCIA OBLIGATORIA (verifica citas, artículos, encuadre curricular y terminología actualizada; señala si el borrador cita leyes derogadas como LOMCE o LOE sin actualizar):
- ESTATAL VIGENTE:
  * LOMLOE (Ley Orgánica 3/2020, de 29 de diciembre, que modifica la LOE 2/2006): enfoque competencial, Perfil de salida, competencias específicas, criterios de evaluación, saberes básicos y Situaciones de Aprendizaje.
  * Ley Orgánica 3/2022, de 31 de marzo, de ordenación e integración de la Formación Profesional (si el texto alude a cualificaciones, itinerarios o marco competencial profesional).
  * RD 217/2022 (ordenación y enseñanzas mínimas de ESO) y RD 243/2022 (Bachillerato).
  * RD 659/2023, de 18 de julio, por el que se desarrolla la ordenación del Sistema de Formación Profesional (referencia obligada cuando proceda o como contraste normativo vigente).
- COMUNIDAD FORAL DE NAVARRA:
  * Decreto Foral 67/2022 (Currículo de la ESO en la Comunidad Foral de Navarra) y Decreto Foral 68/2022 (Currículo de Bachillerato en Navarra).
  * Orden Foral 64/2022 (Evaluación continua, formativa y competencial en Navarra).
  * Decreto Foral 72/2021 (Inclusión educativa, Diseño Universal para el Aprendizaje - DUA y CREENA).
  * LORAFNA (Ley Orgánica 13/1982, de Reintegración y Amejoramiento del Régimen Foral de Navarra).
- NORMATIVA ESPECÍFICA CARGADA / ACTIVA POR EL OPOSITOR:
${customLines}`;
}

function countPlainWordsAndChars(htmlOrText: unknown): { words: number; chars: number } {
  const plain = String(htmlOrText ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return { words: 0, chars: 0 };
  const words = plain.split(/\s+/).filter(Boolean).length;
  return { words, chars: plain.length };
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'> & { model?: string },
  options?: RetryOptions
): Promise<GenerateContentResponse> {
  const primaryModel = params.model ?? DEFAULT_AI_MODEL;
  const fallbackModel = options?.fallbackModel ?? DEFAULT_FALLBACK_AI_MODEL;
  const retryDelaysMs = options?.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const primaryTimeoutMs = options?.primaryTimeoutMs ?? DEFAULT_PRIMARY_TIMEOUT_MS;
  const fallbackTimeoutMs = options?.fallbackTimeoutMs ?? DEFAULT_FALLBACK_TIMEOUT_MS;

  const attemptPlan: Array<{ model: string; delayAfterFailMs: number; timeoutMs: number }> = [];
  for (const delay of retryDelaysMs) {
    attemptPlan.push({ model: primaryModel, delayAfterFailMs: delay, timeoutMs: primaryTimeoutMs });
  }
  attemptPlan.push({ model: fallbackModel, delayAfterFailMs: 0, timeoutMs: fallbackTimeoutMs });

  let lastError: unknown;
  for (let i = 0; i < attemptPlan.length; i += 1) {
    const { model, delayAfterFailMs, timeoutMs } = attemptPlan[i];
    try {
      return await withTimeout(
        ai.models.generateContent({
          ...params,
          model,
          config: sanitizeConfigForModel(params.config, model),
        }),
        timeoutMs,
        model
      );
    } catch (err: unknown) {
      lastError = err;
      const isLast = i === attemptPlan.length - 1;
      const msg = err instanceof Error ? err.message : String(err);
      const isModelNotFound = /\b404\b|NOT_FOUND/i.test(msg) && model !== fallbackModel;
      const isTimedOut = /^TIMEOUT:/i.test(msg) && model !== fallbackModel;
      if ((!isRetryableGeminiError(err) && !isModelNotFound && !isTimedOut) || isLast) {
        throw err;
      }
      if (isModelNotFound || isTimedOut) {
        // Saltar inmediatamente al modelo de respaldo si el primario tarda demasiado o devuelve 404
        i = attemptPlan.length - 2;
        continue;
      }
      if (delayAfterFailMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayAfterFailMs));
      }
    }
  }
  throw lastError;
}

function sendGeminiErrorResponse(
  res: express.Response,
  error: unknown,
  fallbackMessage: string,
  routeLabel: string
) {
  const message = error instanceof Error ? error.message : fallbackMessage;
  console.error(`Error in ${routeLabel}:`, message);
  const status = isRetryableGeminiError(error) ? 503 : 500;
  res.status(status).json({ error: message, retryExhausted: true });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '60mb' }));

  app.use('/api', (req, res, next) => {
    const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim() || '*';
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'oponavarra-api',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/gemini/feedback', async (req, res) => {
    try {
      const {
        topicNumber,
        topicTitle,
        block,
        specialty,
        intro,
        body,
        conclusion,
        normativaList,
        activeNormativas,
        uploadedLawTexts,
        uploadedLawPdfs,
      } = req.body ?? {};
      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título del tema para analizar.' });
        return;
      }

      const ai = getAiClient();
      const customNormativaLines =
        Array.isArray(activeNormativas) && activeNormativas.length > 0
          ? activeNormativas
              .map(
                (n: { code?: string; title?: string; description?: string; quote?: string }) =>
                  `  * ${n.code ?? ''}${n.title ? ` (${n.title})` : ''}: ${n.description ?? ''} ${n.quote ? `| Cita clave: ${n.quote}` : ''}`
              )
              .join('\n')
          : Array.isArray(normativaList) && normativaList.length > 0
            ? normativaList.map((c: unknown) => `  * ${String(c)}`).join('\n')
            : '  * DF 67/2022, OF 64/2022, DF 72/2021';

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
          .slice(0, 2)
          .map(
            (d: { fileName?: string; content?: string }) =>
              `[NORMA SUBIDA: ${String(d.fileName ?? 'Ley')}]\n${String(d.content ?? '').slice(0, 12000)}`
          )
          .join('\n\n');
        if (docsText.trim()) {
          parts.push({
            text: `DOCUMENTOS NORMATIVOS SUBIDOS COMO REFERENCIA:\n${docsText}`,
          });
        }
      }

      const safeIntro = String(intro ?? '').slice(0, 15000);
      const safeBody = String(body ?? '').slice(0, 45000);
      const safeConclusion = String(conclusion ?? '').slice(0, 15000);

      const prompt = `Actúa como miembro experto de un tribunal de oposiciones docentes de Geografía e Historia (Secundaria) en la Comunidad Foral de Navarra.
Evalúa rigurosamente el siguiente borrador de tema para "${specialty ?? 'Geografía e Historia (Secundaria)'}" (Bloque: ${block ?? 'Geografía e Historia'}), contrastando explícitamente sus citas legales, su encuadre curricular y su terminología técnica/normativa frente a la legislación estatal y foral vigente cargada.

TEMA ${topicNumber ?? ''}: ${topicTitle}

${buildCanonicalNormativaReference(customNormativaLines)}

[CAJA 1 - INTRODUCCIÓN]
${safeIntro || '(vacía)'}

[CAJA 2 - DESARROLLO]
${safeBody || '(vacía)'}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA EN NAVARRA]
${safeConclusion || '(vacía)'}

INSTRUCCIONES DE EVALUACIÓN:
- Verifica que todas las citas normativas (LOMLOE, LO 3/2022, RD 659/2023, DF 67/2022, OF 64/2022, DF 72/2021 y normas activas/subidas) sean exactas y estén actualizadas (alerta si falta encuadre o hay terminología obsoleta).
- Comprueba el encuadre curricular (saberes básicos, competencias específicas, Situaciones de Aprendizaje, evaluación formativa, DUA) y la adecuación al límite de ~750 palabras / ~4.500 caracteres (2 caras de folio).`;

      parts.push({ text: prompt });

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Valoración global en 2-3 frases sobre rigor científico, precisión normativa y nivel ante tribunal en Navarra.',
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 2-3 puntos fuertes concretos del borrador.',
              },
              navarraAlignment: {
                type: Type.STRING,
                description: 'Validación explícita de citas legales, encuadre curricular y terminología frente a LOMLOE, LO 3/2022, RD 659/2023 y decretos/órdenes forales de Navarra.',
              },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 2-3 mejoras prioritarias (citas normativas, terminología o extensión de 750 palabras) para subir nota.',
              },
            },
            required: ['summary', 'strengths', 'navarraAlignment', 'improvements'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<Record<string, unknown>>(response.text);
      res.json(parsed);
    } catch (error: unknown) {
      sendGeminiErrorResponse(res, error, 'Error al generar feedback con Gemini.', '/api/gemini/feedback');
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
      sendGeminiErrorResponse(res, error, 'Error al generar mnemotecnia con Gemini.', '/api/gemini/mnemonic');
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
      sendGeminiErrorResponse(res, error, 'Error al comparar evocación con Gemini.', '/api/gemini/compare-recall');
    }
  });

  const EXPERT_BOLD_ITALIC_RULES = `REGLAS ESTRICTAS PARA NEGRITAS (<strong>, densidad máxima 10-15 % del texto) Y CURSIVAS (<em>):
- Aplica <strong> EXCLUSIVAMENTE en estas 6 categorías:
  a) Conceptos disciplinares y vocabulario técnico (ej. <strong>biocenosis</strong>, <strong>eutrofización</strong>, <strong>feudalismo</strong>, <strong>desamortización</strong>), marcándolos SOLO la primera vez que aparecen o se definen en cada epígrafe.
  b) Autores, geógrafos, historiadores, científicos o artistas junto con su año o cronología (ej. <strong>Ernst Haeckel (1866)</strong>, <strong>Von Bertalanffy (1976)</strong>).
  c) Legislación, tratados, cumbres y acuerdos (ej. <strong>Decreto Foral 67/2022</strong>, <strong>Protocolo de Kioto (1998)</strong>, <strong>Acuerdo de París (2015)</strong>).
  d) Instituciones y organismos relevantes (ej. <strong>IPCC</strong>, <strong>UNESCO</strong>, <strong>UICN</strong>, <strong>ONU</strong>).
  e) Hitos cronológicos, periodos históricos y fechas clave (ej. <strong>Revolución Industrial (siglos XVIII-XIX)</strong>, <strong>primavera de 1968</strong>).
  f) Cabezas de lista en enumeraciones con viñetas (ej. <li><strong>Contaminación de la atmósfera:</strong> ...</li>).
- PROHIBIDO poner en negrita oraciones completas, conectores, explicaciones largas o palabras comunes/genéricas (como "espacio geográfico").
- Aplica <em> EXCLUSIVAMENTE para términos en otros idiomas (<em>smog</em>, <em>oikos</em>, <em>fit for 55</em>), nombres científicos y títulos de obras literarias, artísticas o informes (<em>Fundamentos de la Ecología</em>).`;

  function convertMarkdownToBasicHtml(text: string): string {
    const lines = text.split(/\r?\n/);
    const outLines: string[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Markdown table detection: header line with pipes + separator line with ---
      if (
        /^\s*\|.+\|\s*$/.test(line) &&
        i + 1 < lines.length &&
        /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(lines[i + 1])
      ) {
        const parseRow = (rawRow: string) =>
          rawRow
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim());

        const headers = parseRow(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && /^\s*\|.+\|\s*$/.test(lines[i])) {
          bodyRows.push(parseRow(lines[i]));
          i += 1;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
        const tbody =
          bodyRows.length > 0
            ? `<tbody>${bodyRows
                .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
                .join('')}</tbody>`
            : '';
        outLines.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      // Markdown blockquote lines (> ...)
      if (/^\s*>\s*/.test(line)) {
        const quoteParts: string[] = [];
        while (i < lines.length && /^\s*>\s*/.test(lines[i])) {
          const content = lines[i].replace(/^\s*>\s*/, '').trim();
          if (content) quoteParts.push(`<p>${content}</p>`);
          i += 1;
        }
        if (quoteParts.length > 0) {
          outLines.push(`<blockquote>${quoteParts.join('')}</blockquote>`);
        }
        continue;
      }

      outLines.push(line);
      i += 1;
    }

    return outLines
      .join('\n')
      .replace(/^####\s+(.+)$/gm, '<h4>$1</h4>')
      .replace(/^#{1,3}\s+(.+)$/gm, '<h3>$1</h3>')
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w*])\*([^\s*][^*]*?[^\s*]|[^\s*])\*(?!\*)/g, '$1<em>$2</em>');
  }

  const SERVER_BROKEN_ICON_RE =
    /[\uE000-\uF8FF\uFFFD\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;

  function shouldContinueServerLine(prevRaw: string, nextRaw: string): boolean {
    const prev = prevRaw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const next = nextRaw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!prev || !next) return false;
    if (/^\d{1,2}(?:\.\d{1,2})*\.\s+[A-ZÁÉÍÓÚÑ]/.test(next) || /^«/.test(next)) return false;

    const isAllCaps = (s: string) =>
      s.length >= 4 && s.length <= 85 && s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(s);
    if (isAllCaps(prev)) return false;
    if (
      isAllCaps(next) &&
      !/^[IVXLCDM]+\.?$/.test(next) &&
      !/^(?:UNED|UNESCO|ONU|IPCC|LOMLOE|ODS|INE|IGN)\b/.test(next)
    ) {
      return false;
    }

    const openParens = (prev.match(/\(/g) ?? []).length;
    const closeParens = (prev.match(/\)/g) ?? []).length;
    if (openParens > closeParens) return true;

    if (/^[a-záéíóúüñ,.;:)\]]/.test(next)) return true;
    if (!/[.!?:»"…]$/.test(prev)) return true;
    return false;
  }

  function cleanHtmlBlocksAndArtifacts(html: string): string {
    let out = html
      .replace(/\r\n/g, '\n')
      // Convert <p> or <li> leading bullet icon/PUA glyph to clean marker or strip inside <li>
      .replace(/(<li[^>]*>\s*)(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))+\s*/gi, '$1')
      .replace(/<(p|div)[^>]*>\s*(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))+\s*([\s\S]*?)<\/\1>/gi, '<ul><li>$2</li></ul>')
      .replace(/<\/ul>\s*<ul>/gi, '')
      // Remove standalone page numbers inside blocks or after <br>
      .replace(/<br\s*\/?>\s*(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])\s*(?=<\/(p|div|li|h[1-6])>|<br)/gi, '')
      .replace(/<(h[1-6]|p|div|li)[^>]*>\s*(?:&nbsp;|\s|<br\s*\/?>)*(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])?(?:&nbsp;|\s|<br\s*\/?>)*<\/\1>/gi, '')
      // Split <br> before numbered outline items into distinct paragraphs before replacing mid-sentence <br>
      .replace(/<br\s*\/?>\s*(?=\d{1,2}(?:\.\d{1,2})*\.\s+[A-ZÁÉÍÓÚÑ])/gi, '</p><p>')
      // Replace remaining mid-sentence <br> inside blocks with space
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(SERVER_BROKEN_ICON_RE, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    // Rejoin <li> broken by PDF before uppercase/parenthesis closure and merge adjacent <ul>
    out = out
      .replace(/<li>([\s\S]*?)<\/li>\s*<\/ul>\s*<p>([\s\S]*?)<\/p>/gi, (full, liBody, pBody) =>
        shouldContinueServerLine(liBody, pBody)
          ? `<li>${String(liBody).trim()} ${String(pBody).trim()}</li></ul>`
          : full
      )
      .replace(/<\/ul>\s*<ul>/gi, '');

    out = out.replace(/<(h[1-6]|p|div|li|blockquote)[^>]*>\s*<\/\1>/gi, '');
    if (!/(?:https?:\/\/|www\.)\S+/i.test(out.replace(/<[^>]+>/g, ' '))) {
      out = out.replace(/(<h[34][^>]*>\s*Bibliograf[ií]a)\s*(?:y|\/|-|–)\s*webgraf[ií]a(\s*<\/h[34]>)/gi, '$1$2');
    }
    return out.trim();
  }

  function removeBoxArtifactTitles(raw: unknown): string {
    let text = String(raw ?? '');
    text = text.replace(/^===?\s*CAJA[\s\S]*?===?\s*$/gim, '');
    text = text.replace(/<p>\s*===?\s*CAJA[\s\S]*?===?\s*<\/p>/gim, '');
    text = text.replace(/<h3>\s*===?\s*CAJA[\s\S]*?===?\s*<\/h3>/gim, '');
    text = text.replace(/\[\s*CAJA\s*\d[^\]]*\]/gim, '');

    text = text.replace(/<(h[1-6]|p|div)[^>]*>\s*(?:INTRODUCCI[OÓ]N|CONCLUSI[OÓ]N|DESARROLLO|\d{1,4}[\.\-–—]?)\s*<\/\1>/gi, '');
    text = text.replace(/^(?:INTRODUCCI[OÓ]N|CONCLUSI[OÓ]N|DESARROLLO|(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}[\.\-–—]?)\s*$/gim, '');

    text = text
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    return text;
  }

  function splitTextIntoBoxes(rawText: string): { intro: string; body: string; conclusion: string } {
    const text = String(rawText ?? '').trim();
    if (!text) return { intro: '', body: '', conclusion: '' };

    const lines = text.split(/\r?\n/);
    let currentBox: 'intro' | 'body' | 'conclusion' = 'intro';
    const introLines: string[] = [];
    const bodyLines: string[] = [];
    const concLines: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (/===?\s*CAJA\s*1/i.test(trimmed) || /^INTRODUCCIÓN/i.test(trimmed)) {
        currentBox = 'intro';
        continue;
      }
      if (/===?\s*CAJA\s*2/i.test(trimmed) || /^DESARROLLO/i.test(trimmed)) {
        currentBox = 'body';
        continue;
      }
      if (/===?\s*CAJA\s*3/i.test(trimmed) || /^CONCLUSIÓN/i.test(trimmed) || /^BIBLIOGRAFÍA/i.test(trimmed)) {
        currentBox = 'conclusion';
        continue;
      }

      if (currentBox === 'intro') introLines.push(line);
      else if (currentBox === 'body') bodyLines.push(line);
      else concLines.push(line);
    }

    let intro = introLines.join('\n').trim();
    let body = bodyLines.join('\n').trim();
    let conclusion = concLines.join('\n').trim();

    if (!body && !conclusion && intro) {
      const paragraphs = intro.split(/\n\s*\n/).filter(Boolean);
      if (paragraphs.length >= 3) {
        intro = paragraphs[0];
        conclusion = paragraphs[paragraphs.length - 1];
        body = paragraphs.slice(1, paragraphs.length - 1).join('\n\n');
      } else {
        body = intro;
        intro = '';
      }
    }

    return {
      intro: removeBoxArtifactTitles(intro),
      body: removeBoxArtifactTitles(body),
      conclusion: removeBoxArtifactTitles(conclusion),
    };
  }

  function normalizeFullRichHtml(raw: unknown): string {
    let text = removeBoxArtifactTitles(raw);
    if (!text) return '';

    text = convertMarkdownToBasicHtml(text);

    if (/<(p|h1|h2|h3|h4|blockquote|table|ul|ol|li|div)\b/i.test(text)) {
      return cleanHtmlBlocksAndArtifacts(text);
    }

    const lines = text.split(/\r?\n/);
    const outParts: string[] = [];
    let bulletBuf: string[] = [];
    let orderedBuf: string[] = [];
    let paraBuf = '';

    const flushPara = () => {
      if (paraBuf.trim()) {
        outParts.push(`<p>${paraBuf.trim()}</p>`);
      }
      paraBuf = '';
    };

    const flushBullets = () => {
      if (bulletBuf.length > 0) {
        outParts.push(`<ul>${bulletBuf.map((b) => `<li>${b}</li>`).join('')}</ul>`);
        bulletBuf = [];
      }
    };

    const flushOrdered = () => {
      if (orderedBuf.length > 0) {
        outParts.push(`<ol>${orderedBuf.map((b) => `<li>${b}</li>`).join('')}</ol>`);
        orderedBuf = [];
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushPara();
        flushBullets();
        flushOrdered();
        continue;
      }

      const plain = trimmed.replace(SERVER_BROKEN_ICON_RE, '').trim();
      if (!plain || /^(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(plain)) {
        continue;
      }

      const bulletMatch = trimmed.match(/^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[*•\-–—](?=\s))\s*(.+)$/);
      if (bulletMatch) {
        flushPara();
        flushOrdered();
        const item = bulletMatch[1].replace(SERVER_BROKEN_ICON_RE, '').trim();
        if (item) bulletBuf.push(item);
        continue;
      }

      const orderedMatch = plain.match(/^(?:\d{1,2}|[a-z])\)\s+(.+)$/i);
      if (orderedMatch) {
        flushPara();
        flushBullets();
        orderedBuf.push(orderedMatch[1].trim());
        continue;
      }

      if (bulletBuf.length > 0 && shouldContinueServerLine(bulletBuf[bulletBuf.length - 1], plain)) {
        bulletBuf[bulletBuf.length - 1] = `${bulletBuf[bulletBuf.length - 1]} ${plain}`;
        continue;
      }

      if (orderedBuf.length > 0 && shouldContinueServerLine(orderedBuf[orderedBuf.length - 1], plain)) {
        orderedBuf[orderedBuf.length - 1] = `${orderedBuf[orderedBuf.length - 1]} ${plain}`;
        continue;
      }

      flushBullets();
      flushOrdered();

      if (/^<(?:h[1-6]|blockquote|table)\b/i.test(plain)) {
        flushPara();
        outParts.push(plain);
      } else if (!paraBuf) {
        paraBuf = plain;
      } else if (shouldContinueServerLine(paraBuf, plain)) {
        paraBuf += ` ${plain}`;
      } else {
        flushPara();
        paraBuf = plain;
      }
    }
    flushPara();
    flushBullets();
    flushOrdered();

    return outParts.join('');
  }

  function normalizeBoxBulletsToHtml(raw: unknown): string {
    let text = removeBoxArtifactTitles(raw);
    if (!text) return '';

    text = convertMarkdownToBasicHtml(text);

    if (/<(ul|ol|li|blockquote|table)\b/i.test(text)) {
      return cleanHtmlBlocksAndArtifacts(text);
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

    for (const rawLine of lines) {
      const plain = rawLine.replace(SERVER_BROKEN_ICON_RE, '').trim();
      if (!plain || /^(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(plain)) {
        continue;
      }
      const bulletMatch = rawLine.match(/^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[*•\-–—](?=\s)|\d+[.)])\s*(.+)$/);
      if (bulletMatch) {
        const item = bulletMatch[1].replace(SERVER_BROKEN_ICON_RE, '').trim();
        if (item) bulletBuf.push(item);
      } else if (/^<(?:h[1-6]|blockquote|table)\b/i.test(plain)) {
        flushBullets();
        outParts.push(plain);
      } else if (/^<p\b/i.test(plain)) {
        flushBullets();
        outParts.push(cleanHtmlBlocksAndArtifacts(plain));
      } else if (bulletBuf.length > 0 && shouldContinueServerLine(bulletBuf[bulletBuf.length - 1], plain)) {
        bulletBuf[bulletBuf.length - 1] = `${bulletBuf[bulletBuf.length - 1]} ${plain}`;
      } else {
        bulletBuf.push(plain);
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
        ? `Actúa como un editor experto en materiales didácticos y temarios de oposiciones de "${specialty ?? 'Geografía e Historia (AGEH)'}".
Analiza el documento adjunto ("${fileName ?? 'Tema.pdf'}") y VUELCA Y MAQUETA SU CONTENIDO ÍNTEGRO Y COMPLETO en las cajas de estudio siguiendo estas REGLAS ESTRICTAS:

1. FIDELIDAD ABSOLUTA AL CONTENIDO (PROHIBIDO RESUMIR O RECORTAR):
- Respeta el texto original íntegramente: conserva todos los epígrafes, subapartados, párrafos, definiciones, ejemplos, datos numéricos, autores, fechas, referencias didácticas y bibliografía tal como aparecen en el PDF.
- Corrige únicamente erratas tipográficas evidentes (espacios faltantes, palabras cortadas por salto de línea, tildes omitidas en títulos) y elimina numeración de página suelta o encabezados/pies repetitivos de maquetación.

2. DISTRIBUCIÓN EN LAS CAJAS:
- intro (Caja 1 · Marco reutilizable inicial e introducción): Si el documento incluye un encuadre normativo o bloque reutilizable para otros temas, colócalo SIEMPRE AL PRINCIPIO de la introducción, seguido de los apartados iniciales del documento (introducción, definiciones base, esquema inicial, antecedentes o marco teórico).
- body (Caja 2 · Desarrollo completo): Vuelca íntegros TODOS los epígrafes centrales, subepígrafes, tipologías, procesos, modelos y análisis del documento sin omitir ni resumir ningún dato.
- conclusion (Caja 3 · Cierre, impacto, didáctica y bibliografía): Vuelca íntegros los apartados finales del documento (consecuencias, situación actual, aplicación didáctica/TIC, conclusión y bibliografía si constan).
- mnemonics (Caja 4 · Esquema mnemotécnico de apoyo): 2 o 3 acrónimos o reglas breves construidas fielmente a partir de los epígrafes y datos del documento.

3. JERARQUÍA, MAQUETACIÓN Y USO ESTRATÉGICO DE NEGRITAS Y CURSIVAS (HTML LIMPIO):
- Utiliza <h3> para epígrafes principales y <h4> para subepígrafes (NO incluyas títulos genéricos como "INTRODUCCIÓN", "DESARROLLO" o "CONCLUSIÓN").
- Rompe los bloques largos con enumeraciones internas transformándolas en listas claras con viñetas (<ul><li>...</li></ul>).
- Usa citas en bloque (<blockquote>...</blockquote>) para destacar el esquema inicial del tema (con cada punto 1., 1.1., 2. en su propio <p>...</p>), definiciones fundamentales o citas textuales de autores.
- Si algún epígrafe contiene una sucesión densa de hitos cronológicos o tratados/normas (conferencias, cumbres, acuerdos internacionales o leyes), incluye al final del epígrafe una breve tabla resumen (<table><thead><tr><th>Año</th><th>Hito / Norma</th><th>Aspecto clave</th></tr></thead><tbody>...</tbody></table>) sin eliminar el texto desarrollado.
- Si aparece bibliografía, elimina "y Webgrafía" del título si no se incluyen enlaces web.
${EXPERT_BOLD_ITALIC_RULES}
- NO uses Markdown (** ni ## ni *), usa únicamente etiquetas HTML limpias.

4. METADATOS:
- topicNumber: número del tema en 2 dígitos extraído del documento o nombre de archivo (si no aparece, usa "${fallbackNumber ?? '01'}").
- topicTitle: título oficial limpio del tema según el documento.
- block: asigna uno de estos bloques cuando encaje (${blocksStr}) o el bloque temático correspondiente.
- normativaCode: referencia curricular/normativa citada en el documento (o en su defecto "${normativaStr.split(',')[0]?.trim() || 'DF 67/2022'}").
- aulaApplication: aplicación didáctica o recurso de aula mencionado en el documento (si aparece en el texto).
- tribunalTip: consejo práctico de 1 frase basado en los datos clave del documento.`
        : `Actúa como un editor experto en materiales didácticos y síntesis para las oposiciones de "${specialty ?? 'Geografía e Historia (AGEH)'}".
Analiza íntegramente el documento adjunto ("${fileName ?? 'Tema.pdf'}") y maqueta todo su contenido en las cajas de estudio respetando estas REGLAS ESTRICTAS:

1. DISTRIBUCIÓN TEMÁTICA EN LAS 3 CAJAS PRINCIPALES + CAJA 4:
- intro (Caja 1 · Parte reutilizable al principio + Fundamentos e introducción): Coloca SIEMPRE AL PRINCIPIO el encuadre curricular/normativo reutilizable para otros temas del bloque si figura en el documento, seguido de los conceptos iniciales, definiciones base, esquema inicial (en <blockquote>) y marco teórico del tema.
- body (Caja 2 · Desarrollo central, tipologías y procesos): Núcleo principal del tema estructurado en epígrafes <h3> y subepígrafes <h4>, clasificaciones, factores, dinámicas y modelos presentes en el documento.
- conclusion (Caja 3 · Impacto, aplicaciones, problemática o didáctica): Consecuencias, situación actual, problemáticas vigentes, políticas de gestión o recursos didácticos/TIC/curriculares que figuren en el documento.
- mnemonics (Caja 4 · Reglas mnemotécnicas): 2 o 3 acrónimos o reglas mnemotécnicas breves construidas exclusivamente a partir de los datos, cifras o secuencias del documento.

2. JERARQUÍA VISUAL, VIÑETAS, TABLAS, NEGRITAS Y CURSIVAS (HTML LIMPIO):
- Redacta intro, body y conclusion en HTML limpio usando <h3> para epígrafes, <h4> para subepígrafes, <ul><li>...</li></ul> para enumeraciones y listas, y <blockquote> para definiciones nucleares o esquemas iniciales.
- Si un epígrafe acumula varios hitos cronológicos internacionales (cumbres, tratados, conferencias o normas), añade al final una breve tabla resumen (<table><thead><tr><th>Año</th><th>Hito / Norma</th><th>Aspecto clave</th></tr></thead><tbody>...</tbody></table>).
${EXPERT_BOLD_ITALIC_RULES}
- NO devuelvas Markdown (** ni ## ni *).

3. FIDELIDAD ABSOLUTA AL PDF Y CONCRECIÓN DE OPOSICIÓN:
- Utiliza únicamente los datos, autores, teorías, fechas, cifras y ejemplos que aparecen en el documento adjunto. NO inventes ni añadas información externa que no esté en el PDF.
- Conserva todos los datos relevantes para un examen de oposición.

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
          text: `CONTENIDO DEL DOCUMENTO:\n${String(plainText).slice(0, isFullMode ? 320000 : 120000)}`,
        });
      }
      parts.push({ text: instruction });

      const response = await generateContentWithRetry(
        ai,
        {
          contents: { parts },
          config: {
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
      sendGeminiErrorResponse(
        res,
        error,
        'Error al procesar el PDF con Gemini.',
        '/api/gemini/summarize-topic-pdf'
      );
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
          text: `CONTENIDO DEL DOCUMENTO EXTRAÍDO:\n${String(plainText).slice(0, 350000)}`,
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

        const response = await generateContentWithRetry(ai, {
          contents: { parts },
          config: {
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
        });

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
        boxInstruction = `Actúa como editor experto en materiales didácticos y temarios de oposiciones de Secundaria (Geografía e Historia).
Extrae y maqueta el texto íntegro, SIN RESUMIR NI ELIMINAR información, ejemplos, datos numéricos ni referencias, correspondiente al apartado de INTRODUCCIÓN del documento adjunto ("${fileName ?? 'Tema.pdf'}"): desde el inicio de la introducción hasta justo antes del epígrafe "1." (o los apartados introductorios iniciales antes del núcleo central).
REGLAS ESTRICTAS:
- Si el apartado incluye un bloque o párrafo de encuadre curricular/normativo reutilizable para otros temas (por ejemplo, referencias a Real Decreto, Decreto Foral, LOMLOE, currículo de ESO/Bachillerato o asignaturas a las que contribuye el tema), colócalo SIEMPRE AL PRINCIPIO de la Caja 1 en su propio párrafo <p>...</p>, actualizando la normativa a LOMLOE (Ley Orgánica 3/2020), Real Decreto 217/2022 (ESO), Real Decreto 243/2022 (Bachillerato), Decreto Foral 67/2022 y Decreto Foral 68/2022 en Navarra, y coloca justo después el resto de la introducción específica del tema.
- Si el documento adjunto NO incluye ningún encuadre normativo inicial, antepón obligatoriamente al principio de la Caja 1 un párrafo con la fórmula: "De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022..." vinculándolo con las asignaturas, cursos, saberes básicos, recursos didácticos, competencias y ODS correspondientes, manteniendo íntegro a continuación todo el texto introductorio original del documento.
- Corrige únicamente erratas tipográficas evidentes y elimina cabeceras repetidas de página y pies de página (copyright, ISBN, números de página).
- Usa HTML limpio: <h3>/<h4> para subtítulos (SIN poner "INTRODUCCIÓN"), <p> para párrafos, <ul>/<li> para enumeraciones y <blockquote> para destacar el esquema inicial (poniendo CADA punto 1., 1.1., 1.2., 2. en su propio <p>...</p> separado) o definiciones fundamentales.
${EXPERT_BOLD_ITALIC_RULES}
- No uses Markdown (** ni #).
- Devuelve también topicNumber (2 dígitos, respaldo "${fallbackNumber ?? '01'}"), topicTitle limpio, block (ej. ${blocksStr}) y normativaCode si figura.`;
      } else if (box === 'body') {
        boxInstruction = `Actúa como editor experto en materiales didácticos y temarios de oposiciones de Secundaria (Geografía e Historia).
Extrae y maqueta el texto íntegro, SIN RESUMIR NI OMITIR información, ejemplos, datos numéricos ni referencias, correspondiente al DESARROLLO del documento adjunto ("${fileName ?? 'Tema.pdf'}"): desde el epígrafe "1." hasta el final del último epígrafe numerado, justo antes del apartado "CONCLUSIÓN" (o cierre/bibliografía).
REGLAS ESTRICTAS:
- Corrige únicamente erratas tipográficas evidentes y une párrafos o viñetas cortadas por salto de página; elimina solo cabeceras repetidas y pies/números de página.
- Usa HTML limpio: <h3> para epígrafes principales y <h4> para subepígrafes (SIN títulos genéricos como "DESARROLLO").
- Rompe bloques largos con enumeraciones internas en listas claras (<ul><li>...</li></ul>) y usa <blockquote> para definiciones fundamentales o citas textuales de autores.
- Si algún epígrafe contiene una sucesión densa de hitos cronológicos o tratados/normas (conferencias, cumbres, acuerdos internacionales o leyes), incluye al final de ese epígrafe una breve tabla resumen (<table><thead><tr><th>Año</th><th>Hito / Norma</th><th>Aspecto clave</th></tr></thead><tbody>...</tbody></table>) sin eliminar el texto desarrollado.
${EXPERT_BOLD_ITALIC_RULES}
- No uses Markdown (** ni #).`;
      } else {
        boxInstruction = `Actúa como editor experto en materiales didácticos y temarios de oposiciones de Secundaria (Geografía e Historia).
Extrae y maqueta el texto íntegro, SIN RESUMIR NI MODIFICAR información ni referencias, correspondiente al apartado de CONCLUSIÓN y BIBLIOGRAFÍA (si aparece) del documento adjunto ("${fileName ?? 'Tema.pdf'}").
REGLAS ESTRICTAS:
- Corrige únicamente erratas tipográficas evidentes, une párrafos o entradas bibliográficas cortadas por salto de página y elimina cabeceras repetidas y pies/números de página.
- Usa HTML limpio: <h3> para subtítulos y Bibliografía (SIN poner "CONCLUSIÓN", y elimina "y Webgrafía" del título si no incluye enlaces web), <h4> para subepígrafes, <p> para párrafos, <ul>/<li> para entradas bibliográficas o enumeraciones y <blockquote> para definiciones o citas textuales si las hubiera.
${EXPERT_BOLD_ITALIC_RULES}
- No uses Markdown (** ni #).`;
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

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: schemaProps,
            required: requiredFields,
          },
        },
      });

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
      sendGeminiErrorResponse(
        res,
        error,
        'Error al extraer la caja del PDF con Gemini.',
        '/api/gemini/extract-pdf-box'
      );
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
- Usa HTML limpio y válido compatible con editor enriquecido (<p>, <h3>, <h4>, <blockquote>, <table>, <strong>, <em>, <ul>, <li>) en caja1, caja2 y caja3.
${EXPERT_BOLD_ITALIC_RULES}
- No uses Markdown (** ni ##), usa solo HTML limpio.
1. caja1 (Caja 1 - Introducción, ~350-450 palabras si hay espacio o síntesis proporcional manteniendo los 4 bloques obligatorios):
   - Párrafo 1 (SIEMPRE AL INICIO): Inicia obligatoriamente con la fórmula normativa actualizada de Navarra: "De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, que establecen el currículo en la Educación Secundaria Obligatoria y en el Bachillerato, este tema contribuye al desarrollo de las asignaturas de [materias y cursos exactos de ESO y Bachillerato]..." vinculándolo con saberes básicos, recursos didácticos en el aula, competencias específicas, valores cívicos y ODS.
   - Párrafo 2: Justificación y marco disciplinar riguroso (núcleo conceptual, cronología y alcance).
   - Párrafo 3: Propósito expositivo ("A lo largo de este tema...").
   - Bloque 4: Cierra con "El desarrollo de este tema seguirá el siguiente esquema:" seguido del índice numerado completo dentro de <blockquote> (con cada apartado 1., 1.1., 2. en su propio <p>...</p>).
2. caja2 (Caja 2 - Desarrollo y Núcleo Científico, ~490 palabras): Exposición científica rigurosa estructurada en epígrafes y subepígrafes claros (<h3>1. ...</h3>, <h4>1.1. ...</h4>, <p>...</p>, <ul><li>...</li></ul>, <blockquote> para definiciones clave o citas) sintetizando con fidelidad las fuentes adjuntas y añadiendo una breve <table> resumen cronológico (Año | Hito / Norma | Aspecto clave) al final de un epígrafe solo si concentra múltiples cumbres, tratados o normas.
3. caja3 (Caja 3 - Conclusión y Trasposición Didáctica en Navarra, ~130 palabras): Síntesis de cierre y aplicación práctica al aula navarra mediante una Situación de Aprendizaje competencial (DF 67/2022 y DF 68/2022), saberes básicos, competencias específicas, ODS, criterios de evaluación formativa (OF 64/2022) y medidas de inclusión y DUA (DF 72/2021).
4. caja4 (Caja 4 - Reglas Mnemotécnicas): 2 o 3 reglas mnemotécnicas, acrónimos o esquemas mentales de emergencia muy útiles para recordar la estructura del tema durante el examen.
5. aulaApplication y tribunalTip: Una propuesta breve de Situación de Aprendizaje en Navarra y un consejo breve de 1 frase para destacar ante el tribunal.`;

      parts.push({ text: prompt });

      const response = await generateContentWithRetry(ai, {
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
      sendGeminiErrorResponse(
        res,
        error,
        'Error al generar el desarrollo completo del tema con Gemini.',
        '/api/gemini/overwrite-topic-ai'
      );
    }
  });

  app.post('/api/gemini/generate-intro-lomloe', async (req, res) => {
    try {
      const { topicNumber, topicTitle, block, existingBody, existingIntro } = req.body ?? {};
      if (!topicTitle) {
        res.status(400).json({ error: 'Falta el título oficial del tema.' });
        return;
      }

      const ai = getAiClient();
      const bodySnippet =
        typeof existingBody === 'string' && existingBody.trim()
          ? `\n\nDESARROLLO ACTUAL DEL TEMA (ÚSALO PARA ALINEAR EL ESQUEMA NUMERADO DEL BLOQUE 4 CON LOS EPÍGRAFES REALES):\n${existingBody.trim().slice(0, 18000)}`
          : '';
      const introSnippet =
        typeof existingIntro === 'string' && existingIntro.trim()
          ? `\n\nTEXTO INTRODUCTORIO PREVIO DEL TEMA (SI APORTA CONTEXTO O ESQUEMA):\n${existingIntro.trim().slice(0, 6000)}`
          : '';

      const prompt = `# ROL Y OBJETIVO
Eres un preparador experto de oposiciones de Secundaria de Geografía e Historia en la Comunidad Foral de Navarra. Tu única tarea es redactar la Caja 1 (apartado 1. INTRODUCCIÓN) para el tema indicado, replicando exactamente el estilo, rigor académico y estructura normativa de los temas modelo de referencia (LOMLOE Navarra).

DATOS DEL TEMA:
- TEMA ${topicNumber ?? ''}: ${topicTitle}
- Bloque: ${block ?? 'Geografía e Historia'}
- Normativa: Decreto Foral 67/2022 y Decreto Foral 68/2022${bodySnippet}${introSnippet}

# ESTRUCTURA OBLIGATORIA DE LA INTRODUCCIÓN (EN HTML LIMPIO SIN TÍTULOS DE SECCIÓN NI REPETIR EL TÍTULO DEL TEMA)
Redacta exclusivamente los siguientes 4 bloques en este orden estricto, sin añadir epígrafes internos dentro de la introducción ni repetir "TEMA X" ni "1. INTRODUCCIÓN" (pues ya aparecen en el encabezado del editor):

1. Párrafo 1 (<p>...</p>): Encuadre Legislativo y Relación Curricular (SIEMPRE AL INICIO):
   - Inicia obligatoriamente con la fórmula normativa actualizada de Navarra: "De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, que establecen el currículo en la Educación Secundaria Obligatoria y en el Bachillerato, este tema contribuye al desarrollo de las asignaturas de [indicar materias y cursos exactos donde se imparte: ej. Geografía e Historia en 1.º/2.º/3.º/4.º de ESO, Geografía en 2.º de Bachillerato, Historia de España en 2.º de Bachillerato, Historia del Mundo Contemporáneo en 1.º de Bachillerato o Historia del Arte en 2.º de Bachillerato]."
   - Desarrolla inmediatamente cómo se vincula el tema con el currículo: qué nociones o saberes básicos trabaja, en qué curso se aborda con mayor profundidad, qué recursos didácticos o actividades permiten trabajarlo en el aula (mapas, fuentes históricas, obras de arte, prensa, TIC, SITNA/IDENA) y su conexión con las competencias específicas, los valores cívicos y los Objetivos de Desarrollo Sostenible (ODS).

2. Párrafo 2 (<p>...</p>): Justificación y Marco Disciplinar:
   - Explica de forma rigurosa y sintética el núcleo conceptual, histórico o geográfico del tema, delimitando su cronología, alcance y relevancia dentro de la disciplina.

3. Párrafo 3 (<p>...</p>): Propósito y Estructura del Tema:
   - Breve párrafo expositivo que anuncia los objetivos que se van a abordar a lo largo del desarrollo (ej. "A lo largo de este tema realizaremos una aproximación a..., analizaremos..., y finalizaremos nuestra exposición mostrando...").

4. Bloque 4 (<p>El desarrollo de este tema seguirá el siguiente esquema:</p> seguido de <blockquote> con cada punto numerado en su propio <p>...</p>):
   - Concluye la introducción con la frase exacta en su propio <p>: "El desarrollo de este tema seguirá el siguiente esquema:"
   - A continuación incluye un <blockquote> donde CADA epígrafe y subepígrafe numerado completo (1., 1.1., 1.2., 2., etc., incluyendo un último epígrafe de didáctica/recursos si el tema es de Geografía) esté en su propio <p>...</p>.

# REGLAS DE ESTILO Y FORMATO HTML
- Extensión: Entre 350 y 450 palabras en total.
- Tono: Formal, académico, fluido y directo, redactado en prosa cohesionada (sin listas con viñetas <ul>, excepto el esquema final numerado en <blockquote>).
${EXPERT_BOLD_ITALIC_RULES}
- Devuelve únicamente HTML limpio (<p>, <blockquote>, <strong>, <em>) sin Markdown (** ni ##) ni comentarios adicionales.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              caja1: {
                type: Type.STRING,
                description: 'Contenido HTML limpio completo de la Introducción (350-450 palabras, 4 bloques).',
              },
            },
            required: ['caja1'],
          },
        },
      });

      const parsed = parseCleanGeminiJson<{ caja1?: string; intro?: string }>(response.text);
      res.json({
        caja1: String(parsed.caja1 ?? parsed.intro ?? ''),
      });
    } catch (error: unknown) {
      sendGeminiErrorResponse(
        res,
        error,
        'Error al generar la introducción normativa LOMLOE con Gemini.',
        '/api/gemini/generate-intro-lomloe'
      );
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
        attachedPdfText,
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

      const extraPdfBlock =
        typeof attachedPdfText === 'string' && attachedPdfText.trim()
          ? `\n\n[CONTENIDO COMPLETO DEL PDF ADJUNTO]\n${attachedPdfText.trim().slice(0, 55000)}`
          : '';

      const prompt = `Actúa como catedrático experto en didáctica y síntesis de contenidos para las oposiciones de Geografía e Historia (AGEH · Educación Secundaria · Comunidad Foral de Navarra).
Analiza íntegramente el contenido completo del tema/PDF (Cajas 1 a 4 y fuentes) junto con la normativa estatal y foral vigente, y genera una SÍNTESIS ESTRUCTURADA DE EXAMEN ajustada ESTRICTAMENTE al límite máximo de la oposición:
- OBJETIVO MÁXIMO ESTRICTO: entre **650 y 750 palabras máximo** y **máximo ~4.500 caracteres válidos** (texto visible sin etiquetas HTML, sumando caja1 + caja2 + caja3) para poder escribirse íntegramente en las 2 caras de folio del examen.
- ¡MUY IMPORTANTE!: NO superes nunca las 750 palabras ni los 4.500 caracteres visibles entre caja1 + caja2 + caja3, manteniendo el máximo rigor técnico, fechas, autores y encuadre normativo.

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}

${buildCanonicalNormativaReference(normativaLines)}

CONTENIDO COMPLETO DEL TEMA / PDF A SINTETIZAR:
[CAJA 1 ACTUAL]
${String(intro ?? '').slice(0, 25000)}

[CAJA 2 ACTUAL]
${String(body ?? '').slice(0, 65000)}

[CAJA 3 ACTUAL]
${String(conclusion ?? '').slice(0, 25000)}

[CAJA 4 - MNEMOTECNIAS]
${mnemonicsText}${extraPdfBlock}

REGLAS ESTRICTAS DE DISTRIBUCIÓN Y EXTENSIÓN:
1. DISTRIBUCIÓN EQUILIBRADA (TOTAL <= 750 PALABRAS / <= 4.500 CARACTERES VISIBLES):
- caja1 (Caja 1 · Fundamentos, origen y evolución, ~100–130 palabras / ~650–850 caracteres): Conceptos iniciales, definiciones base, antecedentes y encuadre curricular actualizado (LOMLOE / DF 67/2022).
- caja2 (Caja 2 · Desarrollo central, tipologías y procesos, ~420–480 palabras / ~2.500–2.900 caracteres): Núcleo científico riguroso, epígrafes esenciales, autores, fechas, clasificaciones y procesos clave presentes en el tema/PDF.
- caja3 (Caja 3 · Conclusión, problemática, didáctica y normativa Navarra, ~110–130 palabras / ~700–850 caracteres): Síntesis de cierre, problemática actual y Situación de Aprendizaje en Navarra con citas exactas vigentes (DF 67/2022, OF 64/2022, DF 72/2021 y normas vinculadas).
- caja4 (Caja 4 · Mnemotecnias): 2 o 3 acrónimos o reglas mnemotécnicas ultra sintéticas construidas a partir de los datos clave del tema.
- resumenFicha: síntesis ejecutiva en 3 líneas indicando puntos esenciales retenidos y ajuste a 2 caras de folio.

2. FORMATO HTML LIMPIO CON JERARQUÍA, VIÑETAS, NEGRITAS Y CURSIVAS:
- Redacta caja1, caja2 y caja3 exclusivamente en HTML limpio compatible con editor enriquecido usando listas con viñetas (<ul><li>...</li></ul>), <h3> para epígrafes principales y <h4> para subepígrafes, y <blockquote> para definiciones nucleares o esquemas iniciales.
${EXPERT_BOLD_ITALIC_RULES}
- Si algún epígrafe concentra una sucesión densa de hitos cronológicos (cumbres, tratados, acuerdos o normas), incluye al final una breve tabla resumen (<table><thead><tr><th>Año</th><th>Hito / Norma</th><th>Aspecto clave</th></tr></thead><tbody>...</tbody></table>) dentro del límite de extensión.
- NO uses Markdown (** ni ## ni *).

3. RIGOR TÉCNICO Y FIDELIDAD:
- Conserva únicamente los datos históricos/geográficos, autores, fechas, cifras y términos técnicos del contenido real más las referencias normativas actualizadas.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          caja1: {
            type: Type.STRING,
            description: 'Caja 1 sintetizada (~100-130 palabras) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
          },
          caja2: {
            type: Type.STRING,
            description: 'Caja 2 sintetizada (~420-480 palabras) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
          },
          caja3: {
            type: Type.STRING,
            description: 'Caja 3 sintetizada (~110-130 palabras) en HTML <ul><li><strong>Concepto:</strong> explicación</li></ul>.',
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
            description: 'Resumen ejecutivo breve de qué se ha condensado y su ajuste a las 2 caras de examen.',
          },
        },
        required: ['caja1', 'caja2', 'caja3', 'caja4', 'resumenFicha'],
      };

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema,
        },
      });

      let parsed = parseCleanGeminiJson<{
        caja1?: string;
        caja2?: string;
        caja3?: string;
        caja4?: Array<{ title: string; detail: string }>;
        resumenFicha?: string;
      }>(response.text);

      let c1 = normalizeBoxBulletsToHtml(parsed.caja1);
      let c2 = normalizeBoxBulletsToHtml(parsed.caja2);
      let c3 = normalizeBoxBulletsToHtml(parsed.caja3);

      const m1 = countPlainWordsAndChars(c1);
      const m2 = countPlainWordsAndChars(c2);
      const m3 = countPlainWordsAndChars(c3);
      const totalWords = m1.words + m2.words + m3.words;
      const totalChars = m1.chars + m2.chars + m3.chars;

      if (totalWords > 750 || totalChars > 4500) {
        const trimPrompt = `El borrador sintetizado actual tiene ${totalWords} palabras y ${totalChars} caracteres visibles entre caja1, caja2 y caja3, lo que EXCEDE el límite estricto de la oposición (MÁXIMO 750 palabras y MÁXIMO 4.500 caracteres visibles para las 2 caras de folio).

Reajusta y condensa ligeramente caja1 (~110 pal., manteniendo la parte reutilizable para otros temas al principio seguida de la introducción), caja2 (~450 pal.) y caja3 (~120 pal.) para que la suma visible total quede ESTRICTAMENTE POR DEBAJO de 740 palabras y 4.450 caracteres, conservando el rigor técnico, los epígrafes principales y las citas normativas vigentes (LOMLOE, DF 67/2022, OF 64/2022, DF 72/2021). Mantén el formato HTML limpio (<ul>, <li>, <strong>, <h3>).

[CAJA 1]
${c1}

[CAJA 2]
${c2}

[CAJA 3]
${c3}`;

        const trimResp = await generateContentWithRetry(ai, {
          model: DEFAULT_FALLBACK_AI_MODEL,
          contents: trimPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
        const trimParsed = parseCleanGeminiJson<typeof parsed>(trimResp.text);
        if (trimParsed.caja1 || trimParsed.caja2 || trimParsed.caja3) {
          c1 = normalizeBoxBulletsToHtml(trimParsed.caja1 || c1);
          c2 = normalizeBoxBulletsToHtml(trimParsed.caja2 || c2);
          c3 = normalizeBoxBulletsToHtml(trimParsed.caja3 || c3);
          if (Array.isArray(trimParsed.caja4) && trimParsed.caja4.length > 0) {
            parsed.caja4 = trimParsed.caja4;
          }
          if (trimParsed.resumenFicha) {
            parsed.resumenFicha = trimParsed.resumenFicha;
          }
        }
      }

      res.json({
        caja1: c1,
        caja2: c2,
        caja3: c3,
        caja4: Array.isArray(parsed.caja4) ? parsed.caja4 : [],
        resumenFicha: String(parsed.resumenFicha ?? ''),
      });
    } catch (error: unknown) {
      sendGeminiErrorResponse(
        res,
        error,
        'Error al condensar el contenido del tema con Gemini.',
        '/api/gemini/summarize-content-ai'
      );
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
                  `  * ${n.code ?? ''} (${n.title ?? ''}): ${n.description ?? ''} | Cita clave: ${n.quote ?? ''}`
              )
              .join('\n')
          : '  * Decreto Foral 67/2022 (Currículo Secundaria CFN)\n  * Orden Foral 64/2022 (Evaluación CFN)\n  * Decreto Foral 72/2021 (Inclusión y DUA)';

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
          .slice(0, 2)
          .map(
            (d: { fileName?: string; content?: string }) =>
              `[NORMA SUBIDA: ${String(d.fileName ?? 'Ley')}]\n${String(d.content ?? '').slice(0, 12000)}`
          )
          .join('\n\n');
        if (docsText.trim()) {
          parts.push({
            text: `DOCUMENTOS NORMATIVOS SUBIDOS Y ACTIVOS EN DIAGNÓSTICO:\n${docsText}`,
          });
        }
      }

      const safeIntro = String(intro ?? '').slice(0, 15000);
      const safeBody = String(body ?? '').slice(0, 45000);
      const safeConclusion = String(conclusion ?? '').slice(0, 15000);

      const prompt = `Actúa como inspector de educación y presidente de tribunal de oposiciones de Geografía e Historia (Educación Secundaria) en la Comunidad Foral de Navarra.
Audita rigurosamente la siguiente versión del tema tomando explícitamente como referencia la normativa educativa y técnica cargada o vigente (LOMLOE, LO 3/2022, RD 659/2023 y decretos/órdenes forales de Navarra) para validar que las citas legales, el encuadre curricular y la terminología del texto del opositor sean correctos y estén actualizados.

TEMA ${topicNumber ?? ''}: ${topicTitle}
BLOQUE TEMÁTICO: ${block ?? 'Geografía e Historia'}
VERSIÓN AUDITADA: ${versionLabel ?? 'Borrador actual'}

${buildCanonicalNormativaReference(normativaListText)}

TEXTO DEL BORRADOR A AUDITAR:
[CAJA 1 - INTRODUCCIÓN]
${safeIntro || '(vacía)'}

[CAJA 2 - DESARROLLO]
${safeBody || '(vacía)'}

[CAJA 3 - CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA]
${safeConclusion || '(vacía)'}

INSTRUCCIONES DE AUDITORÍA:
1. "normativaBienAplicada": Enumera entre 2 y 4 puntos concretos sobre qué leyes estatales o decretos/órdenes forales de Navarra (LOMLOE, LO 3/2022, RD 659/2023, DF 67/2022, OF 64/2022, DF 72/2021 y leyes cargadas) y qué terminología curricular actualizada ya aparecen correctamente aplicados en este borrador.
2. "carenciasNormativas": Enumera entre 2 y 4 carencias, citas imprecisas/desactualizadas o mejoras normativas y terminológicas concretas respecto a las leyes vigentes y activas, adaptadas al bloque temático "${block ?? 'Geografía e Historia'}".
3. "propuestaParaInsertar": Redacta UN párrafo completo (90-140 palabras) con rigor académico de nivel oposición, listo para insertar en el tema, citando con precisión la normativa estatal y foral pertinente (LOMLOE / DF 67/2022 / OF 64/2022 / DF 72/2021 y normativa activa) contextualizada en el bloque "${block ?? 'Geografía e Historia'}". Devuelve texto limpio sin Markdown (** ni #).
4. "targetBox": Indica la caja más idónea para insertar ese párrafo: "conclusion", "intro" o "body".`;

      parts.push({ text: prompt });

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              normativaBienAplicada: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Leyes, artículos, encuadre curricular o terminología actualizada bien aplicados.',
              },
              carenciasNormativas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Carencias, citas desactualizadas o mejoras normativas y terminológicas según el bloque.',
              },
              propuestaParaInsertar: {
                type: Type.STRING,
                description: 'Párrafo académico con citas exactas actualizadas (LOMLOE / Navarra) listo para insertar.',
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
      sendGeminiErrorResponse(
        res,
        error,
        'Error al auditar el borrador frente a la normativa foral.',
        '/api/gemini/audit-normativa'
      );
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
      sendGeminiErrorResponse(
        res,
        error,
        'Error al redactar el dictado con Gemini.',
        '/api/gemini/polish-dictation'
      );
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
