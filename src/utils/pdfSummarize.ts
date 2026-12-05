import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { AiCompareResult, AiFeedbackResult } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface SummarizedTopicPayload {
  topicNumber: string;
  topicTitle: string;
  block: string;
  normativaCode: string;
  aulaApplication: string;
  tribunalTip: string;
  intro: string;
  body: string;
  conclusion: string;
  mnemonics: Array<{ title: string; detail: string }>;
}

export interface OverwrittenTopicAiPayload {
  intro: string;
  body: string;
  conclusion: string;
  aulaApplication: string;
  tribunalTip: string;
  mnemonics: Array<{ title: string; detail: string }>;
}

export interface CondensedTopicAiPayload {
  intro: string;
  body: string;
  conclusion: string;
  mnemonics: Array<{ title: string; detail: string }>;
  resumenFicha: string;
}

const CLIENT_RETRY_DELAYS_MS = [1500, 3000];

function resolveApiUrl(url: string): string {
  const configuredBase = String(import.meta.env?.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (!configuredBase) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return `${configuredBase}${url.startsWith('/') ? url : `/${url}`}`;
}

export function cleanAndParseJsonText<T>(rawText: string): T {
  let cleaned = (rawText ?? '').trim();
  if (cleaned.startsWith('<')) {
    throw new Error(
      'El servicio de IA devolvió HTML en lugar de JSON (tiempo de espera agotado o servidor API no activo). Vuelve a intentarlo en unos segundos.'
    );
  }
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

  return JSON.parse(cleaned || '{}') as T;
}

export async function safePostApiJson<T>(
  url: string,
  payload: unknown,
  defaultErrorMessage: string
): Promise<T> {
  const targetUrl = resolveApiUrl(url);
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= CLIENT_RETRY_DELAYS_MS.length; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (networkErr: unknown) {
      lastError =
        networkErr instanceof Error
          ? networkErr
          : new Error(defaultErrorMessage);
      if (attempt < CLIENT_RETRY_DELAYS_MS.length) {
        await new Promise((resolve) => setTimeout(resolve, CLIENT_RETRY_DELAYS_MS[attempt]));
        continue;
      }
      throw lastError;
    }

    const rawText = await response.text();
    if (rawText.trimStart().startsWith('<')) {
      const isProxyTransient =
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504 ||
        response.status === 429;
      if (isProxyTransient && attempt < CLIENT_RETRY_DELAYS_MS.length) {
        await new Promise((resolve) => setTimeout(resolve, CLIENT_RETRY_DELAYS_MS[attempt]));
        continue;
      }
      if (response.status === 404 || response.status === 405) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const isStaticPages = /github\.io|netlify\.app|pages\.dev/i.test(host);
        throw new Error(
          isStaticPages
            ? 'Estás abriendo la versión estática (sin servidor Node/Express), donde las funciones de IA no pueden ejecutarse solas. Usa la URL de AI Studio o conecta VITE_API_BASE_URL a tu backend Node (server.ts).'
            : 'La ruta del asistente IA no está disponible en este servidor estático (requiere ejecutar el backend Node/Express con npm run dev o npm start).'
        );
      }
      throw new Error(
        `El servicio de IA tardó demasiado o devolvió una respuesta HTML (HTTP ${response.status}). Inténtalo de nuevo o reduce archivos adjuntos muy pesados.`
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = cleanAndParseJsonText<Record<string, unknown>>(rawText);
    } catch (err: unknown) {
      if (
        (response.status === 502 ||
          response.status === 503 ||
          response.status === 504 ||
          response.status === 429) &&
        attempt < CLIENT_RETRY_DELAYS_MS.length
      ) {
        await new Promise((resolve) => setTimeout(resolve, CLIENT_RETRY_DELAYS_MS[attempt]));
        continue;
      }
      if (!response.ok) {
        throw new Error(`${defaultErrorMessage} (HTTP ${response.status})`);
      }
      throw err instanceof Error ? err : new Error(defaultErrorMessage);
    }

    if (response.ok) {
      return parsed as unknown as T;
    }

    const errMsg =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : defaultErrorMessage;
    lastError = new Error(errMsg);

    const retryable =
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      response.status === 429;
    const serverExhausted = parsed.retryExhausted === true;
    if (retryable && !serverExhausted && attempt < CLIENT_RETRY_DELAYS_MS.length) {
      await new Promise((resolve) => setTimeout(resolve, CLIENT_RETRY_DELAYS_MS[attempt]));
      continue;
    }
    throw lastError;
  }

  throw lastError ?? new Error(defaultErrorMessage);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF.'));
    reader.readAsDataURL(blob);
  });
}

export async function extractTextFromPdfInBrowser(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  try {
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let prevY: number | null = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const textItem = item as {
          str: string;
          hasEOL?: boolean;
          transform?: number[];
        };
        const str = textItem.str ?? '';
        const y = Array.isArray(textItem.transform) ? textItem.transform[5] : null;

        if (prevY !== null && y !== null && Math.abs(y - prevY) > 4) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = str;
        } else {
          if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
            currentLine += ' ';
          }
          currentLine += str;
        }

        if (textItem.hasEOL) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = '';
          prevY = null;
        } else if (y !== null) {
          prevY = y;
        }
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const PDF_ICON_CHARS_RE =
        /[\uE000-\uF8FF\uFFFD\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;

      const normalizedLines: string[] = [];
      for (const rawLine of lines) {
        let line = rawLine.replace(/\u00A0/g, ' ').trim();
        // Convert leading PDF icon/bullet symbol into clean "- " before stripping decorative glyphs
        if (/^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))\s*/.test(line)) {
          line = `- ${line.replace(/^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))+\s*/, '')}`;
        }
        line = line.replace(PDF_ICON_CHARS_RE, '').replace(/[ \t]{2,}/g, ' ').trim();
        if (!line) continue;
        if (/^(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(line)) {
          continue;
        }

        const prev = normalizedLines[normalizedLines.length - 1];
        const isBulletOrNumbered = /^(?:[-•*]|\d{1,2}(?:\.\d{1,2})*[.)]|[a-z]\))\s+/i.test(line);
        const isUpperHeading =
          line.length >= 4 &&
          line.length <= 85 &&
          line === line.toUpperCase() &&
          /[A-ZÁÉÍÓÚÑ]/.test(line);

        if (
          prev &&
          !isBulletOrNumbered &&
          !isUpperHeading &&
          (/^[a-záéíóúñ,;(]/.test(line) || !/[.!?:;]$/.test(prev))
        ) {
          normalizedLines[normalizedLines.length - 1] = `${prev} ${line}`;
        } else {
          normalizedLines.push(line);
        }
      }

      const pageJoined = normalizedLines.join('\n').trim();
      if (pageJoined) {
        pageTexts.push(pageJoined);
      }
    }

    return pageTexts.join('\n\n').trim();
  } finally {
    await loadingTask.destroy();
  }
}

export interface NormativaPayloadInput {
  code: string;
  title: string;
  description: string;
  quote: string;
  uploadedFileName?: string;
  uploadedBlob?: Blob | null;
}

async function prepareUploadedNormativaAttachments(
  activeNormativas: NormativaPayloadInput[]
): Promise<{
  uploadedLawTexts: Array<{ fileName: string; content: string }>;
  uploadedLawPdfs: Array<{ fileName: string; base64: string }>;
}> {
  const uploadedLawPdfs: Array<{ fileName: string; base64: string }> = [];
  const uploadedLawTexts: Array<{ fileName: string; content: string }> = [];

  for (const law of activeNormativas) {
    if (!law.uploadedBlob || !law.uploadedFileName) continue;
    const lower = law.uploadedFileName.toLowerCase();
    const isPdf = law.uploadedBlob.type === 'application/pdf' || lower.endsWith('.pdf');
    if (isPdf) {
      let extracted = '';
      try {
        extracted = await extractTextFromPdfInBrowser(law.uploadedBlob);
      } catch {
        extracted = '';
      }
      if (extracted.replace(/\s+/g, '').length >= 80) {
        uploadedLawTexts.push({
          fileName: law.uploadedFileName,
          content: extracted.slice(0, 25000),
        });
      } else if (law.uploadedBlob.size <= 6 * 1024 * 1024 && uploadedLawPdfs.length < 2) {
        const base64 = await blobToBase64(law.uploadedBlob);
        uploadedLawPdfs.push({ fileName: law.uploadedFileName, base64 });
      }
    } else if (
      lower.endsWith('.txt') ||
      lower.endsWith('.md') ||
      lower.endsWith('.json') ||
      law.uploadedBlob.type.startsWith('text/') ||
      law.uploadedBlob.type === 'application/json'
    ) {
      const txt = await law.uploadedBlob.text();
      if (txt.trim()) {
        uploadedLawTexts.push({
          fileName: law.uploadedFileName,
          content: txt.slice(0, 25000),
        });
      }
    }
  }

  return { uploadedLawTexts, uploadedLawPdfs };
}

export async function requestAiFeedback(params: {
  topicNumber: string;
  topicTitle: string;
  block?: string;
  specialty: string;
  intro: string;
  body: string;
  conclusion: string;
  normativaList: string[];
  activeNormativas?: NormativaPayloadInput[];
}): Promise<AiFeedbackResult> {
  const { uploadedLawTexts, uploadedLawPdfs } =
    Array.isArray(params.activeNormativas) && params.activeNormativas.length > 0
      ? await prepareUploadedNormativaAttachments(params.activeNormativas)
      : { uploadedLawTexts: [], uploadedLawPdfs: [] };

  return safePostApiJson<AiFeedbackResult>(
    '/api/gemini/feedback',
    {
      topicNumber: params.topicNumber,
      topicTitle: params.topicTitle,
      block: params.block,
      specialty: params.specialty,
      intro: params.intro,
      body: params.body,
      conclusion: params.conclusion,
      normativaList: params.normativaList,
      activeNormativas: (params.activeNormativas ?? []).map((n) => ({
        code: n.code,
        title: n.title,
        description: n.description,
        quote: n.quote,
      })),
      uploadedLawTexts,
      uploadedLawPdfs,
    },
    'No se pudo obtener respuesta del servicio IA.'
  );
}

export async function requestAiMnemonic(params: {
  topicNumber: string;
  topicTitle: string;
  specialty: string;
  body: string;
}): Promise<{ mnemonics: Array<{ title: string; detail: string }> }> {
  return safePostApiJson<{ mnemonics: Array<{ title: string; detail: string }> }>(
    '/api/gemini/mnemonic',
    params,
    'No se pudo generar mnemotecnia con IA.'
  );
}

export async function requestAiCompareRecall(params: {
  topicNumber: string;
  topicTitle: string;
  recallText: string;
  masterText: string;
}): Promise<AiCompareResult> {
  return safePostApiJson<AiCompareResult>(
    '/api/gemini/compare-recall',
    params,
    'Error al analizar la evocación con IA.'
  );
}

export async function summarizePdfIntoTopicBoxes(params: {
  file: Blob;
  fileName: string;
  specialty: string;
  normativaList: string[];
  fallbackNumber?: string;
  existingBlocks?: string[];
  mode?: 'full' | 'summary';
}): Promise<SummarizedTopicPayload> {
  const { pdfBase64, plainText } = await preparePdfFilePayload(params.file, params.fileName);

  return safePostApiJson<SummarizedTopicPayload>(
    '/api/gemini/summarize-topic-pdf',
    {
      fileName: params.fileName,
      pdfBase64,
      plainText,
      specialty: params.specialty,
      normativaList: params.normativaList,
      fallbackNumber: params.fallbackNumber,
      existingBlocks: params.existingBlocks,
      mode: params.mode ?? 'summary',
    },
    params.mode === 'full'
      ? 'Error al volcar el contenido íntegro del PDF con IA.'
      : 'Error al resumir el PDF con IA.'
  );
}

export type PdfBoxTarget = 'intro' | 'body' | 'conclusion' | 'mnemonics';

export interface ExtractPdfSingleBoxResponse {
  box: PdfBoxTarget;
  content?: string;
  topicNumber?: string;
  topicTitle?: string;
  block?: string;
  normativaCode?: string;
  aulaApplication?: string;
  tribunalTip?: string;
  mnemonics?: Array<{ title: string; detail: string }>;
}

export async function preparePdfFilePayload(
  file: Blob,
  fileName: string
): Promise<{ pdfBase64?: string; plainText?: string }> {
  const isPdf =
    file.type === 'application/pdf' ||
    fileName.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    try {
      const extractedText = await extractTextFromPdfInBrowser(file);
      if (extractedText.replace(/\s+/g, '').length >= 80) {
        return { plainText: extractedText };
      }
    } catch {
      // Fall back to base64 PDF only if browser extraction fails or PDF is scanned
    }
    return { pdfBase64: await blobToBase64(file) };
  }
  return { plainText: await file.text() };
}

export async function extractPdfSingleBoxWithAi(params: {
  box: PdfBoxTarget;
  fileName: string;
  pdfBase64?: string;
  plainText?: string;
  specialty: string;
  normativaList: string[];
  fallbackNumber?: string;
  existingBlocks?: string[];
}): Promise<ExtractPdfSingleBoxResponse> {
  return safePostApiJson<ExtractPdfSingleBoxResponse>(
    '/api/gemini/extract-pdf-box',
    params,
    'No se pudo extraer la caja del PDF con IA.'
  );
}

export async function overwriteTopicWithAi(params: {
  topicNumber: string;
  topicTitle: string;
  block: string;
  normativaDetails: Array<{ code: string; title: string; quote: string }>;
  jsonBaseText?: string;
  attachedFiles: Array<{ fileName: string; blob: Blob }>;
}): Promise<OverwrittenTopicAiPayload> {
  const pdfAttachments: Array<{ fileName: string; base64: string }> = [];
  const textSources: Array<{ fileName: string; content: string }> = [];
  let accumulatedPdfBytes = 0;

  for (const item of params.attachedFiles) {
    const lower = item.fileName.toLowerCase();
    const isPdf = item.blob.type === 'application/pdf' || lower.endsWith('.pdf');
    if (isPdf) {
      let extracted = '';
      try {
        extracted = await extractTextFromPdfInBrowser(item.blob);
      } catch {
        extracted = '';
      }
      if (extracted.replace(/\s+/g, '').length >= 80) {
        textSources.push({ fileName: item.fileName, content: extracted.slice(0, 25000) });
      } else if (
        item.blob.size <= 8 * 1024 * 1024 &&
        accumulatedPdfBytes + item.blob.size <= 14 * 1024 * 1024 &&
        pdfAttachments.length < 3
      ) {
        const base64 = await blobToBase64(item.blob);
        pdfAttachments.push({ fileName: item.fileName, base64 });
        accumulatedPdfBytes += item.blob.size;
      }
    } else if (
      lower.endsWith('.txt') ||
      lower.endsWith('.md') ||
      lower.endsWith('.csv') ||
      item.blob.type.startsWith('text/')
    ) {
      const txt = await item.blob.text();
      if (txt.trim()) {
        textSources.push({ fileName: item.fileName, content: txt.slice(0, 25000) });
      }
    }
  }

  const raw = await safePostApiJson<{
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
  }>(
    '/api/gemini/overwrite-topic-ai',
    {
      topicNumber: params.topicNumber,
      topicTitle: params.topicTitle,
      block: params.block,
      normativaDetails: params.normativaDetails,
      jsonBaseText: params.jsonBaseText,
      textSources,
      pdfAttachments,
    },
    'No se pudo generar el desarrollo completo con IA.'
  );

  return {
    intro: String(raw.caja1 ?? raw.intro ?? ''),
    body: String(raw.caja2 ?? raw.body ?? ''),
    conclusion: String(raw.caja3 ?? raw.conclusion ?? ''),
    mnemonics: Array.isArray(raw.caja4)
      ? raw.caja4
      : Array.isArray(raw.mnemonics)
        ? raw.mnemonics
        : [],
    aulaApplication: String(raw.aulaApplication ?? ''),
    tribunalTip: String(raw.tribunalTip ?? ''),
  };
}

export async function summarizeTopicContentWithAi(params: {
  topicNumber: string;
  topicTitle: string;
  block: string;
  intro: string;
  body: string;
  conclusion: string;
  mnemonics: Array<{ title: string; detail: string }>;
  normativaDetails: Array<{ code: string; title: string; quote: string }>;
  attachedPdfText?: string;
}): Promise<CondensedTopicAiPayload> {
  const raw = await safePostApiJson<{
    caja1?: string;
    caja2?: string;
    caja3?: string;
    caja4?: Array<{ title: string; detail: string }>;
    resumenFicha?: string;
  }>(
    '/api/gemini/summarize-content-ai',
    params,
    'No se pudo resumir el contenido del tema con IA.'
  );

  return {
    intro: String(raw.caja1 ?? ''),
    body: String(raw.caja2 ?? ''),
    conclusion: String(raw.caja3 ?? ''),
    mnemonics: Array.isArray(raw.caja4) ? raw.caja4 : [],
    resumenFicha: String(raw.resumenFicha ?? ''),
  };
}

export async function auditTopicNormativaWithAi(params: {
  topicNumber: string;
  topicTitle: string;
  block: string;
  versionLabel: string;
  intro: string;
  body: string;
  conclusion: string;
  activeNormativas: NormativaPayloadInput[];
}) {
  const { uploadedLawTexts, uploadedLawPdfs } = await prepareUploadedNormativaAttachments(
    params.activeNormativas
  );

  return safePostApiJson<{
    auditedVersionLabel: string;
    normativaBienAplicada: string[];
    carenciasNormativas: string[];
    propuestaParaInsertar: string;
    targetBox: 'intro' | 'body' | 'conclusion';
  }>(
    '/api/gemini/audit-normativa',
    {
      topicNumber: params.topicNumber,
      topicTitle: params.topicTitle,
      block: params.block,
      versionLabel: params.versionLabel,
      intro: params.intro,
      body: params.body,
      conclusion: params.conclusion,
      activeNormativas: params.activeNormativas.map((n) => ({
        code: n.code,
        title: n.title,
        description: n.description,
        quote: n.quote,
      })),
      uploadedLawTexts,
      uploadedLawPdfs,
    },
    'No se pudo auditar el borrador frente a la normativa foral.'
  );
}

export async function polishDictationWithAi(params: {
  rawText: string;
  contextLabel?: string;
  topicNumber?: string;
  topicTitle?: string;
  block?: string;
  asHtml?: boolean;
}): Promise<{ polishedText: string }> {
  return safePostApiJson<{ polishedText: string }>(
    '/api/gemini/polish-dictation',
    params,
    'No se pudo redactar el dictado con IA.'
  );
}

export async function generateIntroLomloeWithAi(params: {
  topicNumber: string;
  topicTitle: string;
  block: string;
  existingBody?: string;
  existingIntro?: string;
}): Promise<{ intro: string }> {
  const res = await safePostApiJson<{ caja1?: string }>(
    '/api/gemini/generate-intro-lomloe',
    params,
    'No se pudo generar la introducción normativa LOMLOE con IA.'
  );
  return {
    intro: String(res.caja1 ?? '').trim(),
  };
}
