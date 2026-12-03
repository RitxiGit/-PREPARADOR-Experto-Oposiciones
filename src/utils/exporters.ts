import { jsPDF } from 'jspdf';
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

function paragraphXml(
  text: string,
  opts?: { bold?: boolean; sizeHalfPt?: number; color?: string; spaceAfter?: number; spaceBefore?: number }
): string {
  const boldTag = opts?.bold ? '<w:b/>' : '';
  const sizeTag = opts?.sizeHalfPt
    ? `<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`
    : '<w:sz w:val="22"/><w:szCs w:val="22"/>';
  const colorTag = opts?.color ? `<w:color w:val="${opts.color}"/>` : '';
  const beforeAttr = opts?.spaceBefore ? ` w:before="${opts.spaceBefore}"` : '';
  const spacingTag = `<w:spacing${beforeAttr} w:after="${opts?.spaceAfter ?? 120}" w:line="276" w:lineRule="auto"/>`;

  return `<w:p>
    <w:pPr>${spacingTag}</w:pPr>
    <w:r>
      <w:rPr>${boldTag}${sizeTag}${colorTag}</w:rPr>
      <w:t xml:space="preserve">${escapeXml(text)}</w:t>
    </w:r>
  </w:p>`;
}

function htmlToDocxParagraphs(rawHtmlOrText: string, emptyFallback: string): string[] {
  const plainFallback = stripHtmlToPlainText(rawHtmlOrText).trim();
  if (!plainFallback) {
    return [paragraphXml(emptyFallback, { sizeHalfPt: 21, color: '64748B', spaceAfter: 120 })];
  }

  const looksHtml = /<\/?(p|div|br|b|strong|i|em|u|h1|h2|h3|ul|ol|li|span)\b/i.test(
    rawHtmlOrText
  );

  if (!looksHtml || typeof DOMParser === 'undefined') {
    return plainFallback
      .split('\n')
      .map((line) => paragraphXml(line, { sizeHalfPt: 22, spaceAfter: line.trim() ? 100 : 40 }));
  }

  try {
    const doc = new DOMParser().parseFromString(rawHtmlOrText, 'text/html');
    const out: string[] = [];

    const pushParagraphLines = (text: string, opts?: { bold?: boolean; sizeHalfPt?: number; color?: string; spaceAfter?: number; spaceBefore?: number }) => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (clean) out.push(paragraphXml(clean, opts));
    };

    const walkBlock = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent ?? '').trim();
        if (t) out.push(paragraphXml(t, { sizeHalfPt: 22, spaceAfter: 100 }));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
        pushParagraphLines(el.textContent ?? '', {
          bold: true,
          sizeHalfPt: 23,
          color: '1E3A8A',
          spaceBefore: 140,
          spaceAfter: 60,
        });
        return;
      }

      if (tag === 'UL' || tag === 'OL') {
        let index = 1;
        el.childNodes.forEach((child) => {
          if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toUpperCase() === 'LI') {
            const prefix = tag === 'OL' ? `${index}. ` : '• ';
            index += 1;
            pushParagraphLines(`${prefix}${child.textContent ?? ''}`, {
              sizeHalfPt: 22,
              spaceAfter: 80,
            });
          } else {
            walkBlock(child);
          }
        });
        return;
      }

      if (tag === 'LI') {
        pushParagraphLines(`• ${el.textContent ?? ''}`, { sizeHalfPt: 22, spaceAfter: 80 });
        return;
      }

      if (tag === 'P' || tag === 'DIV') {
        const hasChildBlocks = Array.from(el.children).some((c) =>
          ['P', 'DIV', 'H1', 'H2', 'H3', 'UL', 'OL'].includes(c.tagName.toUpperCase())
        );
        if (hasChildBlocks) {
          el.childNodes.forEach(walkBlock);
        } else {
          const textWithBreaks = (el.innerHTML || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '');
          const tmp = doc.createElement('textarea');
          tmp.innerHTML = textWithBreaks;
          const decoded = tmp.value;
          decoded.split('\n').forEach((line) => {
            if (line.trim()) {
              out.push(paragraphXml(line.trim(), { sizeHalfPt: 22, spaceAfter: 100 }));
            }
          });
        }
        return;
      }

      el.childNodes.forEach(walkBlock);
    };

    doc.body.childNodes.forEach(walkBlock);

    if (out.length > 0) return out;
  } catch {
    // fallback to plain lines
  }

  return plainFallback
    .split('\n')
    .map((line) => paragraphXml(line, { sizeHalfPt: 22, spaceAfter: line.trim() ? 100 : 40 }));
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

  const effectiveBody = stripHtmlToPlainText(topic.body).trim()
    ? topic.body
    : topic.jsonContent ?? '';

  const paragraphs: string[] = [
    paragraphXml(`TEMA ${topic.number}: ${topic.title}`, {
      bold: true,
      sizeHalfPt: 30,
      color: '1E3A8A',
      spaceAfter: 80,
    }),
    paragraphXml(`${specialtyLabel} · Bloque: ${topic.block} · Normativa: ${topic.normativaCode}`, {
      sizeHalfPt: 18,
      color: '64748B',
      spaceAfter: 200,
    }),
    paragraphXml('1. INTRODUCCIÓN', {
      bold: true,
      sizeHalfPt: 24,
      color: '1E3A8A',
      spaceBefore: 120,
      spaceAfter: 80,
    }),
    ...htmlToDocxParagraphs(topic.intro, '(Sin contenido en Introducción)'),
    paragraphXml('2. DESARROLLO', {
      bold: true,
      sizeHalfPt: 24,
      color: '15803D',
      spaceBefore: 200,
      spaceAfter: 80,
    }),
    ...htmlToDocxParagraphs(effectiveBody, '(Sin contenido en Desarrollo)'),
    paragraphXml('3. CONCLUSIÓN', {
      bold: true,
      sizeHalfPt: 24,
      color: '1E3A8A',
      spaceBefore: 200,
      spaceAfter: 80,
    }),
    ...htmlToDocxParagraphs(topic.conclusion, '(Sin contenido en Conclusión)'),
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
  anchor.download = `OpoNavarra_Tema_${safeNumber}_Completo.docx`;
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
    ...htmlToDocxParagraphs(recallHtmlOrText, '(Folio en blanco vacío)'),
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

interface PdfContentBlock {
  kind: 'heading' | 'paragraph' | 'bullet';
  text: string;
}

const WIN_ANSI_EXTRA_CODEPOINTS = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160,
  0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

function sanitizePdfText(raw: string): string {
  const mapped = raw
    .replace(/\u00a0/g, ' ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/⇒/g, '=>')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~')
    .replace(/[✓✔]/g, '[v]')
    .replace(/★/g, '*')
    .replace(/•/g, '-')
    .replace(/[ \t]+/g, ' ');

  let out = '';
  for (const ch of mapped) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      cp === 0x0a ||
      cp === 0x0d ||
      (cp >= 0x20 && cp <= 0xff) ||
      WIN_ANSI_EXTRA_CODEPOINTS.has(cp)
    ) {
      out += ch;
    } else {
      out += ' ';
    }
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

function htmlToPdfBlocks(rawHtmlOrText: string, emptyFallback: string): PdfContentBlock[] {
  const plainFallback = stripHtmlToPlainText(rawHtmlOrText).trim();
  if (!plainFallback) {
    return [{ kind: 'paragraph', text: sanitizePdfText(emptyFallback) }];
  }

  const looksHtml = /<\/?(p|div|br|b|strong|i|em|u|h1|h2|h3|ul|ol|li|span)\b/i.test(
    rawHtmlOrText
  );

  if (!looksHtml || typeof DOMParser === 'undefined') {
    const blocks: PdfContentBlock[] = [];
    for (const rawLine of plainFallback.split('\n')) {
      const clean = sanitizePdfText(rawLine);
      if (!clean) continue;
      if (/^(?:\d+\.\s+[A-ZÁÉÍÓÚÑ]|[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s\d.,:-]{6,})$/.test(clean) && clean.length < 95) {
        blocks.push({ kind: 'heading', text: clean });
      } else if (/^[-*]\s+/.test(clean)) {
        blocks.push({ kind: 'bullet', text: clean.replace(/^[-*]\s+/, '- ') });
      } else {
        blocks.push({ kind: 'paragraph', text: clean });
      }
    }
    return blocks.length > 0 ? blocks : [{ kind: 'paragraph', text: sanitizePdfText(emptyFallback) }];
  }

  try {
    const doc = new DOMParser().parseFromString(rawHtmlOrText, 'text/html');
    const blocks: PdfContentBlock[] = [];

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const clean = sanitizePdfText(node.textContent ?? '');
        if (clean) blocks.push({ kind: 'paragraph', text: clean });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
        const clean = sanitizePdfText(el.textContent ?? '');
        if (clean) blocks.push({ kind: 'heading', text: clean });
        return;
      }

      if (tag === 'UL' || tag === 'OL') {
        let index = 1;
        el.childNodes.forEach((child) => {
          if (
            child.nodeType === Node.ELEMENT_NODE &&
            (child as HTMLElement).tagName.toUpperCase() === 'LI'
          ) {
            const prefix = tag === 'OL' ? `${index}. ` : '- ';
            index += 1;
            const clean = sanitizePdfText(child.textContent ?? '');
            if (clean) blocks.push({ kind: 'bullet', text: `${prefix}${clean}` });
          } else {
            walk(child);
          }
        });
        return;
      }

      if (tag === 'LI') {
        const clean = sanitizePdfText(el.textContent ?? '');
        if (clean) blocks.push({ kind: 'bullet', text: `- ${clean}` });
        return;
      }

      if (tag === 'P' || tag === 'DIV') {
        const hasChildBlocks = Array.from(el.children).some((c) =>
          ['P', 'DIV', 'H1', 'H2', 'H3', 'UL', 'OL'].includes(c.tagName.toUpperCase())
        );
        if (hasChildBlocks) {
          el.childNodes.forEach(walk);
        } else {
          const textWithBreaks = (el.innerHTML || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '');
          const tmp = doc.createElement('textarea');
          tmp.innerHTML = textWithBreaks;
          tmp.value.split('\n').forEach((line) => {
            const clean = sanitizePdfText(line);
            if (clean) blocks.push({ kind: 'paragraph', text: clean });
          });
        }
        return;
      }

      el.childNodes.forEach(walk);
    };

    doc.body.childNodes.forEach(walk);
    if (blocks.length > 0) return blocks;
  } catch {
    // fallback below
  }

  return plainFallback
    .split('\n')
    .map((l) => sanitizePdfText(l))
    .filter(Boolean)
    .map((text) => ({ kind: 'paragraph' as const, text }));
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function createPdfWriter(footerPrefix: string) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 18;
  const marginTop = 20;
  const marginBottom = 20;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const writeWrappedLines = (
    text: string,
    opts: {
      font?: 'helvetica' | 'times';
      style?: 'normal' | 'bold' | 'italic';
      sizePt: number;
      color: [number, number, number];
      lineHeightMm: number;
      indentMm?: number;
      spaceBeforeMm?: number;
      spaceAfterMm?: number;
    }
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    if (opts.spaceBeforeMm) {
      y += opts.spaceBeforeMm;
    }
    doc.setFont(opts.font ?? 'helvetica', opts.style ?? 'normal');
    doc.setFontSize(opts.sizePt);
    doc.setTextColor(...opts.color);

    const indent = opts.indentMm ?? 0;
    const lines = doc.splitTextToSize(clean, contentWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(opts.lineHeightMm + 1);
      doc.text(line, marginX + indent, y);
      y += opts.lineHeightMm;
    }
    if (opts.spaceAfterMm) {
      y += opts.spaceAfterMm;
    }
  };

  const drawDivider = (color: [number, number, number] = [203, 213, 225]) => {
    ensureSpace(4);
    doc.setDrawColor(...color);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
  };

  const writeSectionHeader = (title: string, color: [number, number, number]) => {
    ensureSpace(14);
    writeWrappedLines(title, {
      font: 'helvetica',
      style: 'bold',
      sizePt: 11.5,
      color,
      lineHeightMm: 5.5,
      spaceBeforeMm: 3,
      spaceAfterMm: 2,
    });
  };

  const writeContentBlocks = (blocks: PdfContentBlock[]) => {
    for (const block of blocks) {
      if (block.kind === 'heading') {
        ensureSpace(10);
        writeWrappedLines(block.text, {
          font: 'helvetica',
          style: 'bold',
          sizePt: 10.5,
          color: [30, 58, 95],
          lineHeightMm: 5.2,
          spaceBeforeMm: 2.5,
          spaceAfterMm: 1.5,
        });
      } else if (block.kind === 'bullet') {
        writeWrappedLines(block.text, {
          font: 'times',
          style: 'normal',
          sizePt: 10.5,
          color: [30, 41, 59],
          lineHeightMm: 5.0,
          indentMm: 4,
          spaceAfterMm: 1.5,
        });
      } else {
        writeWrappedLines(block.text, {
          font: 'times',
          style: 'normal',
          sizePt: 10.5,
          color: [30, 41, 59],
          lineHeightMm: 5.2,
          spaceAfterMm: 2.2,
        });
      }
    }
  };

  const finalizeBlob = (): Blob => {
    const totalPages = doc.getNumberOfPages();
    const safeFooter = sanitizePdfText(footerPrefix);
    for (let page = 1; page <= totalPages; page += 1) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${safeFooter}  ·  Página ${page} de ${totalPages}`, marginX, pageHeight - 10);
    }
    return doc.output('blob');
  };

  return {
    writeWrappedLines,
    drawDivider,
    writeSectionHeader,
    writeContentBlocks,
    finalizeBlob,
  };
}

export function downloadTopicAsPdf(topic: TopicItem, specialtyLabel: string): void {
  const effectiveBody = stripHtmlToPlainText(topic.body).trim()
    ? topic.body
    : topic.jsonContent ?? '';

  const pdf = createPdfWriter(`OpoNavarra Studio · Tema ${topic.number}`);

  pdf.writeWrappedLines(`TEMA ${topic.number}: ${topic.title}`, {
    font: 'helvetica',
    style: 'bold',
    sizePt: 14,
    color: [30, 58, 95],
    lineHeightMm: 6.4,
    spaceAfterMm: 1.5,
  });

  pdf.writeWrappedLines(
    `${specialtyLabel} · Bloque: ${topic.block} · Normativa: ${topic.normativaCode}`,
    {
      font: 'helvetica',
      style: 'normal',
      sizePt: 9,
      color: [100, 116, 139],
      lineHeightMm: 4.5,
      spaceAfterMm: 3,
    }
  );

  pdf.drawDivider();

  pdf.writeSectionHeader('1. INTRODUCCIÓN', [30, 58, 95]);
  pdf.writeContentBlocks(htmlToPdfBlocks(topic.intro, '(Sin contenido en Introducción)'));

  pdf.writeSectionHeader('2. DESARROLLO', [45, 106, 79]);
  pdf.writeContentBlocks(htmlToPdfBlocks(effectiveBody, '(Sin contenido en Desarrollo)'));

  pdf.writeSectionHeader('3. CONCLUSIÓN', [30, 58, 95]);
  pdf.writeContentBlocks(htmlToPdfBlocks(topic.conclusion, '(Sin contenido en Conclusión)'));

  const blob = pdf.finalizeBlob();
  const safeNumber = topic.number.replace(/[^a-zA-Z0-9_-]/g, '');
  triggerBlobDownload(blob, `OpoNavarra_Tema_${safeNumber}_Completo.pdf`);
}

export function downloadBlankSheetAsPdf(
  titleText: string,
  recallHtmlOrText: string,
  specialtyLabel: string,
  retentionPercent?: number
): void {
  const dateLabel = new Date().toLocaleDateString('es-ES');
  const pdf = createPdfWriter(`OpoNavarra Studio · Folio en Blanco · ${dateLabel}`);

  pdf.writeWrappedLines(titleText || 'Simulacro Folio en Blanco', {
    font: 'helvetica',
    style: 'bold',
    sizePt: 14,
    color: [30, 58, 95],
    lineHeightMm: 6.4,
    spaceAfterMm: 1.5,
  });

  pdf.writeWrappedLines(
    `Folio en Blanco (Evocación Activa) · ${specialtyLabel} · ${dateLabel}`,
    {
      font: 'helvetica',
      style: 'normal',
      sizePt: 9,
      color: [100, 116, 139],
      lineHeightMm: 4.5,
      spaceAfterMm: 3,
    }
  );

  pdf.drawDivider();
  pdf.writeContentBlocks(htmlToPdfBlocks(recallHtmlOrText, '(Folio en blanco vacío)'));

  if (typeof retentionPercent === 'number') {
    pdf.drawDivider();
    pdf.writeWrappedLines(`Índice de retención estimado: ${retentionPercent}%`, {
      font: 'helvetica',
      style: 'bold',
      sizePt: 10,
      color: [45, 106, 79],
      lineHeightMm: 5,
    });
  }

  const safeName = (titleText || 'folio_en_blanco')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);

  const blob = pdf.finalizeBlob();
  triggerBlobDownload(blob, `OpoNavarra_Folio_${safeName || 'evocacion'}.pdf`);
}
