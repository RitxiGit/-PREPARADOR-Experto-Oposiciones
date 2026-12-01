import JSZip from 'jszip';
import type { TopicItem } from '../types';
import { stripHtmlToPlainText } from './richText';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function paragraphXml(text: string, opts?: { bold?: boolean; sizeHalfPt?: number; color?: string; spaceAfter?: number }): string {
  const boldTag = opts?.bold ? '<w:b/>' : '';
  const sizeTag = opts?.sizeHalfPt ? `<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>` : '<w:sz w:val="22"/><w:szCs w:val="22"/>';
  const colorTag = opts?.color ? `<w:color w:val="${opts.color}"/>` : '';
  const spacingTag = `<w:spacing w:after="${opts?.spaceAfter ?? 120}" w:line="276" w:lineRule="auto"/>`;

  return `<w:p>
    <w:pPr>${spacingTag}</w:pPr>
    <w:r>
      <w:rPr>${boldTag}${sizeTag}${colorTag}</w:rPr>
      <w:t xml:space="preserve">${escapeXml(text)}</w:t>
    </w:r>
  </w:p>`;
}

export async function downloadTopicAsDocx(topic: TopicItem, specialtyLabel: string): Promise<void> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const plainIntro = stripHtmlToPlainText(topic.intro);
  const rawPlainBody = stripHtmlToPlainText(topic.body).trim();
  const plainBody = rawPlainBody || stripHtmlToPlainText(topic.jsonContent ?? '');
  const plainConclusion = stripHtmlToPlainText(topic.conclusion);

  const paragraphs: string[] = [
    paragraphXml(`TEMA ${topic.number}: ${topic.title}`, { bold: true, sizeHalfPt: 30, color: '1E3A8A', spaceAfter: 80 }),
    paragraphXml(`${specialtyLabel} · Bloque: ${topic.block} · Normativa: ${topic.normativaCode}`, { sizeHalfPt: 18, color: '64748B', spaceAfter: 200 }),
    paragraphXml('1. INTRODUCCIÓN FIJA (MARCO CURRICULAR)', { bold: true, sizeHalfPt: 24, color: '1E3A8A', spaceAfter: 80 }),
    ...plainIntro.split('\n').filter(Boolean).map((line) => paragraphXml(line, { sizeHalfPt: 22 })),
    paragraphXml('2. DESARROLLO CIENTÍFICO Y EPÍGRAFES', { bold: true, sizeHalfPt: 24, color: '15803D', spaceAfter: 80 }),
    ...plainBody.split('\n').map((line) => paragraphXml(line, { sizeHalfPt: 22, spaceAfter: line.trim() ? 100 : 40 })),
    paragraphXml('3. CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA EN NAVARRA', { bold: true, sizeHalfPt: 24, color: '1E3A8A', spaceAfter: 80 }),
    ...plainConclusion.split('\n').filter(Boolean).map((line) => paragraphXml(line, { sizeHalfPt: 22 })),
    paragraphXml('4. ESQUEMA MNEMOTÉCNICO DE EMERGENCIA', { bold: true, sizeHalfPt: 22, color: 'D97706', spaceAfter: 80 }),
    ...topic.mnemonics.map((m) => paragraphXml(`• ${m.title}: ${m.detail}`, { sizeHalfPt: 20 })),
  ];

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const safeNumber = topic.number.replace(/[^a-zA-Z0-9_-]/g, '');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `OpoNavarra_Tema_${safeNumber}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function downloadBoxTextAsDocx(
  boxTitle: string,
  htmlContent: string,
  fileNamePrefix: string
): Promise<void> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const plainText = stripHtmlToPlainText(htmlContent);
  const dateLabel = new Date().toLocaleDateString('es-ES');

  const paragraphs: string[] = [
    paragraphXml(boxTitle, { bold: true, sizeHalfPt: 26, color: '1E3A8A', spaceAfter: 80 }),
    paragraphXml(`OpoNavarra Studio · ${dateLabel}`, { sizeHalfPt: 16, color: '64748B', spaceAfter: 160 }),
    ...plainText.split('\n').map((line) =>
      paragraphXml(line, { sizeHalfPt: 22, spaceAfter: line.trim() ? 100 : 40 })
    ),
  ];

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${fileNamePrefix}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadBoxTextAsTxt(
  boxTitle: string,
  htmlContent: string,
  fileNamePrefix: string
): void {
  const plainText = stripHtmlToPlainText(htmlContent);
  const content = `${boxTitle}\n${'='.repeat(Math.min(60, boxTitle.length || 20))}\n\n${plainText}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${fileNamePrefix}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function downloadBlankSheetAsDocx(
  titleText: string,
  recallHtmlOrText: string,
  specialtyLabel: string
): Promise<void> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const plainRecall = stripHtmlToPlainText(recallHtmlOrText);
  const dateLabel = new Date().toLocaleDateString('es-ES');

  const paragraphs: string[] = [
    paragraphXml(titleText || 'Simulacro Folio en Blanco', {
      bold: true,
      sizeHalfPt: 28,
      color: '1E3A8A',
      spaceAfter: 80,
    }),
    paragraphXml(`OpoNavarra Studio · Evocación Activa · ${specialtyLabel} · ${dateLabel}`, {
      sizeHalfPt: 18,
      color: '64748B',
      spaceAfter: 180,
    }),
    ...plainRecall.split('\n').map((line) =>
      paragraphXml(line, { sizeHalfPt: 22, spaceAfter: line.trim() ? 100 : 40 })
    ),
  ];

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const safeName = (titleText || 'folio_en_blanco')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `OpoNavarra_Folio_${safeName || 'evocacion'}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadBlankSheetAsTxt(titleText: string, recallHtmlOrText: string): void {
  const plainRecall = stripHtmlToPlainText(recallHtmlOrText);
  const content = `${titleText}\n${'='.repeat(Math.min(60, titleText.length || 20))}\n\n${plainRecall}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const safeName = (titleText || 'folio_en_blanco')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `OpoNavarra_Folio_${safeName || 'evocacion'}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
