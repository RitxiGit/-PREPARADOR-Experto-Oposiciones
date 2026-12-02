import type { AiCompareResult, AiFeedbackResult } from '../types';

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

export function cleanAndParseJsonText<T>(rawText: string): T {
  let cleaned = (rawText ?? '').trim();
  if (cleaned.startsWith('<')) {
    throw new Error(
      'El servicio de IA devolvió una respuesta HTML en lugar de JSON. Verifica que los archivos adjuntos no sean demasiado pesados o recarga la página.'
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
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const rawText = await response.text();
  if (rawText.trimStart().startsWith('<')) {
    throw new Error(
      'El endpoint de IA devolvió una página HTML en lugar de JSON. Recarga la aplicación o reduce el tamaño de los PDFs adjuntos.'
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = cleanAndParseJsonText<Record<string, unknown>>(rawText);
  } catch (err: unknown) {
    if (!response.ok) {
      throw new Error(`${defaultErrorMessage} (HTTP ${response.status})`);
    }
    throw err instanceof Error ? err : new Error(defaultErrorMessage);
  }

  if (!response.ok) {
    const errMsg =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : defaultErrorMessage;
    throw new Error(errMsg);
  }

  return parsed as unknown as T;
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

export async function requestAiFeedback(params: {
  topicNumber: string;
  topicTitle: string;
  specialty: string;
  intro: string;
  body: string;
  conclusion: string;
  normativaList: string[];
}): Promise<AiFeedbackResult> {
  return safePostApiJson<AiFeedbackResult>(
    '/api/gemini/feedback',
    params,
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
  const retryDelaysMs = [2000, 4000, 8000];
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    const response = await fetch('/api/gemini/extract-pdf-box', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const rawText = await response.text();
    if (rawText.trimStart().startsWith('<')) {
      if ((response.status === 503 || response.status === 429) && attempt < retryDelaysMs.length) {
        await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
        continue;
      }
      throw new Error(
        'El endpoint de IA devolvió una página HTML en lugar de JSON. Recarga la aplicación o reduce el tamaño del PDF adjunto.'
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = cleanAndParseJsonText<Record<string, unknown>>(rawText);
    } catch (err: unknown) {
      if ((response.status === 503 || response.status === 429) && attempt < retryDelaysMs.length) {
        await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
        continue;
      }
      if (!response.ok) {
        throw new Error(`Error al extraer la caja del PDF (HTTP ${response.status})`);
      }
      throw err instanceof Error ? err : new Error('Respuesta JSON no válida al extraer el PDF.');
    }

    if (response.ok) {
      return parsed as unknown as ExtractPdfSingleBoxResponse;
    }

    const errMsg =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : `Error al extraer la caja del PDF (HTTP ${response.status})`;
    lastError = new Error(errMsg);

    const retryable = response.status === 503 || response.status === 429;
    const serverExhausted = parsed.retryExhausted === true;
    if (retryable && !serverExhausted && attempt < retryDelaysMs.length) {
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
      continue;
    }
    throw lastError;
  }

  throw lastError ?? new Error('No se pudo extraer la caja del PDF con IA.');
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
      if (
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
  activeNormativas: Array<{
    code: string;
    title: string;
    description: string;
    quote: string;
    uploadedFileName?: string;
    uploadedBlob?: Blob | null;
  }>;
}) {
  const uploadedLawPdfs: Array<{ fileName: string; base64: string }> = [];
  const uploadedLawTexts: Array<{ fileName: string; content: string }> = [];

  for (const law of params.activeNormativas) {
    if (!law.uploadedBlob || !law.uploadedFileName) continue;
    const lower = law.uploadedFileName.toLowerCase();
    const isPdf = law.uploadedBlob.type === 'application/pdf' || lower.endsWith('.pdf');
    if (isPdf) {
      if (law.uploadedBlob.size <= 6 * 1024 * 1024 && uploadedLawPdfs.length < 2) {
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
          content: txt.slice(0, 20000),
        });
      }
    }
  }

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
