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

export async function summarizePdfIntoTopicBoxes(params: {
  file: Blob;
  fileName: string;
  specialty: string;
  normativaList: string[];
  fallbackNumber?: string;
  existingBlocks?: string[];
}): Promise<SummarizedTopicPayload> {
  const isPdf =
    params.file.type === 'application/pdf' ||
    params.fileName.toLowerCase().endsWith('.pdf');

  let pdfBase64: string | undefined;
  let plainText: string | undefined;

  if (isPdf) {
    pdfBase64 = await blobToBase64(params.file);
  } else {
    plainText = await params.file.text();
  }

  const response = await fetch('/api/gemini/summarize-topic-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: params.fileName,
      pdfBase64,
      plainText,
      specialty: params.specialty,
      normativaList: params.normativaList,
      fallbackNumber: params.fallbackNumber,
      existingBlocks: params.existingBlocks,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Error al resumir el PDF con IA.');
  }

  return data as SummarizedTopicPayload;
}
