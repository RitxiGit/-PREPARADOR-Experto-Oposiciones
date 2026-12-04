import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Check,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Mic,
  MicOff,
  Redo2,
  Save,
  Sparkles,
  Type,
  Underline,
  Undo2,
  Volume2,
} from 'lucide-react';
import type { DictationMode } from './voiceEngine';

const ALLOWED_FONT_SIZES = new Set(['16px', '18px', '21px', '24px']);

export type FontSizeOption = '16px' | '18px' | '21px' | '24px';

const FONT_SIZE_OPTIONS: Array<{ value: FontSizeOption; label: string }> = [
  { value: '16px', label: 'Normal (16px)' },
  { value: '18px', label: 'Mediano (18px)' },
  { value: '21px', label: 'Grande (21px)' },
  { value: '24px', label: 'Título (24px)' },
];

function looksLikeHtml(value: string): boolean {
  if (typeof value !== 'string') return false;
  return /<\/?(p|div|br|b|strong|i|em|u|h1|h2|h3|h4|ul|ol|li|span|blockquote|table|thead|tbody|tr|th|td)\b/i.test(value);
}

export function stripHtmlToPlainText(value: string): string {
  if (typeof value !== 'string' || !value) return '';
  if (!looksLikeHtml(value)) return value;

  if (typeof DOMParser === 'undefined') {
    return value
      .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|tr)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
  }

  try {
    const doc = new DOMParser().parseFromString(value, 'text/html');
    const lines: string[] = [];

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        lines.push(node.textContent ?? '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (tag === 'BR') {
        lines.push('\n');
        return;
      }

      const isBlock =
        tag === 'P' ||
        tag === 'DIV' ||
        tag === 'H1' ||
        tag === 'H2' ||
        tag === 'H3' ||
        tag === 'H4' ||
        tag === 'LI' ||
        tag === 'BLOCKQUOTE' ||
        tag === 'TR';

      if (tag === 'LI') {
        lines.push('- ');
      } else if (tag === 'TD' || tag === 'TH') {
        if (el.previousElementSibling) lines.push(' | ');
      }

      el.childNodes.forEach(walk);

      if (isBlock) {
        lines.push('\n');
      }
    };

    doc.body.childNodes.forEach(walk);
    return lines
      .join('')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch {
    return value
      .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|tr)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
  }
}

const BROKEN_ICON_CHARS_RE =
  /[\uE000-\uF8FF\uFFFD\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;

const LEADING_BULLET_RE =
  /^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\-–—*]|\uE000-\uF8FF|\uFFFD)+\s*/;

const STANDALONE_PAGE_NUMBER_RE = /^(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])$/i;

function stripIconGlyphsFromText(text: string): string {
  return text.replace(BROKEN_ICON_CHARS_RE, '').replace(/\u00A0/g, ' ');
}

function isEmptyOrPageNumNode(el: HTMLElement): boolean {
  const plain = stripIconGlyphsFromText(el.textContent ?? '').trim();
  if (!plain) {
    // Allow if it contains non-text meaningful content? Only BR/empty spans exist in editor
    return true;
  }
  return STANDALONE_PAGE_NUMBER_RE.test(plain);
}

function shouldContinuePlainLine(prevRaw: string, nextRaw: string): boolean {
  const prev = prevRaw.replace(/\s+/g, ' ').trim();
  const next = nextRaw.replace(/\s+/g, ' ').trim();
  if (!prev || !next) return false;
  if (/^\d{1,2}(?:\.\d{1,2})*\.\s+[A-ZÁÉÍÓÚÑ]/.test(next)) return false;
  if (/^«/.test(next)) return false;

  const isAllCaps = (s: string) =>
    s.length >= 4 && s.length <= 85 && s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(s);
  if (isAllCaps(prev)) return false;
  if (isAllCaps(next) && !/^[IVXLCDM]+\.?$/.test(next) && !/^(?:UNED|UNESCO|ONU|IPCC|LOMLOE|ODS|INE|IGN)\b/.test(next)) {
    return false;
  }

  const openParens = (prev.match(/\(/g) ?? []).length;
  const closeParens = (prev.match(/\)/g) ?? []).length;
  if (openParens > closeParens) return true;

  if (/^[a-záéíóúüñ,.;:)\]]/.test(next)) return true;
  if (!/[.!?:»"…]$/.test(prev)) return true;
  return false;
}

function buildElementFromPlainText(doc: Document, text: string): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');

  let currentUl: HTMLUListElement | null = null;
  let currentOl: HTMLOListElement | null = null;
  let lastLi: HTMLLIElement | null = null;
  let paragraphBuf = '';

  const flushParagraph = () => {
    if (paragraphBuf.trim()) {
      const p = doc.createElement('p');
      p.textContent = paragraphBuf.trim();
      fragment.appendChild(p);
    }
    paragraphBuf = '';
  };

  const flushLists = () => {
    currentUl = null;
    currentOl = null;
    lastLi = null;
  };

  for (const rawLine of rawLines) {
    const lineNoIcons = rawLine.trim();
    if (!lineNoIcons) {
      flushParagraph();
      flushLists();
      continue;
    }

    const plainCheck = stripIconGlyphsFromText(lineNoIcons).trim();
    if (!plainCheck || STANDALONE_PAGE_NUMBER_RE.test(plainCheck)) {
      continue;
    }

    // Check bullet line (including broken PDF bullet icons like □, ■, ▪, \uF0B7, •, -, *)
    const bulletMatch = lineNoIcons.match(
      /^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))\s*(.+)$/
    );
    if (bulletMatch) {
      flushParagraph();
      currentOl = null;
      const itemText = stripIconGlyphsFromText(bulletMatch[1]).replace(/\s{2,}/g, ' ').trim();
      if (!itemText) continue;
      if (!currentUl) {
        currentUl = doc.createElement('ul');
        currentUl.className = 'list-disc pl-6 my-1.5 space-y-1';
        fragment.appendChild(currentUl);
      }
      const li = doc.createElement('li');
      li.textContent = itemText;
      currentUl.appendChild(li);
      lastLi = li;
      continue;
    }

    // Check numbered list item like "1)" or "a)"
    const numberedListMatch = plainCheck.match(/^(?:(\d{1,2}|[a-z])\))\s+(.+)$/i);
    if (numberedListMatch) {
      flushParagraph();
      currentUl = null;
      const itemText = numberedListMatch[2].replace(/\s{2,}/g, ' ').trim();
      if (!itemText) continue;
      if (!currentOl) {
        currentOl = doc.createElement('ol');
        currentOl.className = 'list-decimal pl-6 my-1.5 space-y-1';
        fragment.appendChild(currentOl);
      }
      const li = doc.createElement('li');
      li.textContent = itemText;
      currentOl.appendChild(li);
      lastLi = li;
      continue;
    }

    // If we are inside an active list and the next line continues the item, merge it
    if (lastLi && shouldContinuePlainLine(lastLi.textContent ?? '', plainCheck)) {
      lastLi.textContent = `${(lastLi.textContent ?? '').trim()} ${plainCheck}`;
      continue;
    }

    flushLists();

    const isHeading =
      /^(?:\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÑ]|[A-ZÁÉÍÓÚÑ0-9\s.,:()/-]{4,80})$/.test(plainCheck) &&
      plainCheck === plainCheck.toUpperCase() &&
      /[A-ZÁÉÍÓÚÑ]/.test(plainCheck);

    if (isHeading) {
      flushParagraph();
      const h3 = doc.createElement('h3');
      h3.className = 'font-sans font-bold text-[15px] text-[#1E3A8A] mt-2.5 mb-1';
      h3.textContent = plainCheck;
      fragment.appendChild(h3);
      continue;
    }

    if (!paragraphBuf) {
      paragraphBuf = plainCheck;
    } else if (shouldContinuePlainLine(paragraphBuf, plainCheck)) {
      paragraphBuf += ` ${plainCheck}`;
    } else {
      flushParagraph();
      paragraphBuf = plainCheck;
    }
  }

  flushParagraph();
  return fragment;
}

function sanitizeNode(sourceNode: Node, targetDoc: Document, insideLi = false): Node | null {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    let txt = stripIconGlyphsFromText(sourceNode.textContent ?? '');
    if (insideLi) {
      txt = txt.replace(LEADING_BULLET_RE, '');
    }
    if (!txt) return null;
    return targetDoc.createTextNode(txt);
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const sourceEl = sourceNode as HTMLElement;
  const tag = sourceEl.tagName.toUpperCase();

  if (tag === 'P' || tag === 'DIV' || tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'BLOCKQUOTE') {
    if (isEmptyOrPageNumNode(sourceEl)) {
      return null;
    }
  }

  let targetTag: string | null = null;
  if (tag === 'B' || tag === 'STRONG') targetTag = 'strong';
  else if (tag === 'I' || tag === 'EM') targetTag = 'em';
  else if (tag === 'U') targetTag = 'u';
  else if (tag === 'H1' || tag === 'H2' || tag === 'H3') targetTag = 'h3';
  else if (tag === 'H4') targetTag = 'h4';
  else if (tag === 'BLOCKQUOTE') targetTag = 'blockquote';
  else if (tag === 'TABLE' || tag === 'THEAD' || tag === 'TBODY' || tag === 'TR' || tag === 'TH' || tag === 'TD') {
    targetTag = tag.toLowerCase();
  }
  else if (tag === 'P' || tag === 'DIV') targetTag = 'p';
  else if (tag === 'BR') targetTag = 'br';
  else if (tag === 'UL' || tag === 'OL') targetTag = tag.toLowerCase();
  else if (tag === 'LI') targetTag = 'li';
  else if (tag === 'SPAN' || tag === 'FONT') targetTag = 'span';

  if (!targetTag) {
    const frag = targetDoc.createDocumentFragment();
    sourceEl.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, targetDoc, insideLi);
      if (cleanChild) frag.appendChild(cleanChild);
    });
    return frag;
  }

  const cleanEl = targetDoc.createElement(targetTag);

  if (targetTag === 'h3') {
    cleanEl.className = 'font-sans font-bold text-[15px] text-[#1E3A8A] mt-3 mb-1';
  } else if (targetTag === 'h4') {
    cleanEl.className = 'font-sans font-semibold text-[14px] text-[#334155] mt-2 mb-0.5';
  } else if (targetTag === 'blockquote') {
    cleanEl.className = 'border-l-3 border-slateBlue/40 bg-slateBlueLight/35 pl-3.5 pr-3 py-2 rounded-r-md my-2';
  } else if (targetTag === 'ul') {
    cleanEl.className = 'list-disc pl-6 my-1.5 space-y-1';
  } else if (targetTag === 'ol') {
    cleanEl.className = 'list-decimal pl-6 my-1.5 space-y-1';
  } else if (targetTag === 'table') {
    cleanEl.className = 'w-full border-collapse my-2.5 text-[13px] font-sans';
  } else if (targetTag === 'th') {
    cleanEl.className = 'border border-slate-300 bg-slateBlueLight/70 text-slateBlue font-bold px-2.5 py-1.5 text-left';
  } else if (targetTag === 'td') {
    cleanEl.className = 'border border-slate-300 px-2.5 py-1.5 text-left align-top';
  } else if (targetTag === 'span') {
    const rawSize = sourceEl.style?.fontSize;
    if (ALLOWED_FONT_SIZES.has(rawSize)) {
      cleanEl.style.fontSize = rawSize;
    }
  }

  if (targetTag !== 'br') {
    let firstChild = true;
    sourceEl.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, targetDoc, targetTag === 'li' && firstChild);
      if (cleanChild) {
        cleanEl.appendChild(cleanChild);
        if (cleanChild.textContent?.trim()) {
          firstChild = false;
        }
      }
    });
  }

  if (
    (targetTag === 'p' || targetTag === 'li' || targetTag === 'h3' || targetTag === 'h4' || targetTag === 'blockquote' || targetTag === 'table') &&
    !cleanEl.textContent?.trim()
  ) {
    return null;
  }

  return cleanEl;
}

function populateSafeContainer(container: HTMLElement, value: string) {
  const doc = container.ownerDocument;
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  if (typeof value !== 'string' || !value) {
    const p = doc.createElement('p');
    p.appendChild(doc.createElement('br'));
    container.appendChild(p);
    return;
  }

  if (!looksLikeHtml(value)) {
    container.appendChild(buildElementFromPlainText(doc, value));
    return;
  }

  try {
    const parsed = new DOMParser().parseFromString(value, 'text/html');
    parsed.body.childNodes.forEach((node) => {
      const clean = sanitizeNode(node, doc);
      if (clean) container.appendChild(clean);
    });
  } catch {
    container.appendChild(buildElementFromPlainText(doc, stripHtmlToPlainText(value)));
  }
}

function serializeSafeHtml(container: HTMLElement): string {
  try {
    const tempDoc = document.implementation.createHTMLDocument('');
    const wrapper = tempDoc.createElement('div');
    container.childNodes.forEach((node) => {
      const clean = sanitizeNode(node, tempDoc);
      if (clean) wrapper.appendChild(clean);
    });
    return wrapper.innerHTML;
  } catch {
    return container.textContent ?? '';
  }
}

/**
 * Renders formatted rich text safely as pure React JSX nodes (zero dangerouslySetInnerHTML).
 */
export const SafeRichTextView: React.FC<{ value: string; className?: string }> = ({
  value,
  className = '',
}) => {
  if (typeof value !== 'string' || !value) return null;

  if (typeof DOMParser === 'undefined') {
    return <div className={className}>{stripIconGlyphsFromText(stripHtmlToPlainText(value))}</div>;
  }

  let parsedBody: HTMLElement | null = null;
  try {
    if (!looksLikeHtml(value)) {
      const tempDoc = new DOMParser().parseFromString('<div></div>', 'text/html');
      const frag = buildElementFromPlainText(tempDoc, value);
      tempDoc.body.firstElementChild?.appendChild(frag);
      parsedBody = tempDoc.body.firstElementChild as HTMLElement;
    } else {
      parsedBody = new DOMParser().parseFromString(value, 'text/html').body;
    }
  } catch {
    return <div className={className}>{stripIconGlyphsFromText(stripHtmlToPlainText(value))}</div>;
  }

  if (!parsedBody) return null;

  const renderNode = (node: Node, key: string, stripLeadingBullet = false): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) {
      let text = stripIconGlyphsFromText(node.textContent ?? '');
      if (stripLeadingBullet) {
        text = text.replace(LEADING_BULLET_RE, '');
      }
      return text;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (
      (tag === 'P' || tag === 'DIV' || tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'LI' || tag === 'BLOCKQUOTE') &&
      isEmptyOrPageNumNode(el)
    ) {
      return null;
    }

    const children = Array.from(el.childNodes).map((child, idx) =>
      renderNode(child, `${key}-${idx}`, tag === 'LI' && idx === 0)
    );

    if (tag === 'BR') return ' ';
    if (tag === 'B' || tag === 'STRONG') {
      return (
        <strong key={key} className="font-bold text-[#0F172A]">
          {children}
        </strong>
      );
    }
    if (tag === 'I' || tag === 'EM') return <em key={key} className="italic">{children}</em>;
    if (tag === 'U') return <u key={key}>{children}</u>;
    if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
      return (
        <h3
          key={key}
          className="font-sans font-bold text-[15.5px] text-slateBlue mt-3 mb-1"
        >
          {children}
        </h3>
      );
    }
    if (tag === 'H4') {
      return (
        <h4
          key={key}
          className="font-sans font-semibold text-[14.5px] text-[#334155] mt-2 mb-0.5"
        >
          {children}
        </h4>
      );
    }
    if (tag === 'BLOCKQUOTE') {
      return (
        <blockquote
          key={key}
          className="border-l-[3px] border-slateBlue/45 bg-slateBlueLight/35 pl-3.5 pr-3 py-2 rounded-r-md my-2 text-ink"
        >
          {children}
        </blockquote>
      );
    }
    if (tag === 'TABLE') {
      return (
        <div key={key} className="overflow-x-auto my-2.5">
          <table className="w-full border-collapse text-[13px] font-sans">
            {children}
          </table>
        </div>
      );
    }
    if (tag === 'THEAD') return <thead key={key}>{children}</thead>;
    if (tag === 'TBODY') return <tbody key={key}>{children}</tbody>;
    if (tag === 'TR') return <tr key={key}>{children}</tr>;
    if (tag === 'TH') {
      return (
        <th
          key={key}
          className="border border-slate-300 bg-slateBlueLight/70 text-slateBlue font-bold px-2.5 py-1.5 text-left"
        >
          {children}
        </th>
      );
    }
    if (tag === 'TD') {
      return (
        <td key={key} className="border border-slate-300 px-2.5 py-1.5 text-left align-top">
          {children}
        </td>
      );
    }
    if (tag === 'UL') {
      return (
        <ul key={key} className="list-disc pl-5 sm:pl-6 my-2 space-y-1.5">
          {children}
        </ul>
      );
    }
    if (tag === 'OL') {
      return (
        <ol key={key} className="list-decimal pl-5 sm:pl-6 my-2 space-y-1.5">
          {children}
        </ol>
      );
    }
    if (tag === 'LI') return <li key={key} className="leading-relaxed">{children}</li>;
    if (tag === 'SPAN' || tag === 'FONT') {
      const size = el.style && ALLOWED_FONT_SIZES.has(el.style.fontSize) ? el.style.fontSize : undefined;
      return (
        <span key={key} style={size ? { fontSize: size } : undefined}>
          {children}
        </span>
      );
    }
    return (
      <p key={key} className="mb-2 last:mb-0 leading-relaxed">
        {children}
      </p>
    );
  };

  return (
    <div className={className}>
      {Array.from(parsedBody.childNodes).map((node, idx) =>
        renderNode(node, `srt-${idx}`)
      )}
    </div>
  );
};

export interface EditorVoiceProps {
  isListeningHere?: boolean;
  isPolishingHere?: boolean;
  isReadingHere?: boolean;
  dictationMode?: DictationMode;
  liveTranscript?: string;
  onChangeDictationMode?: (mode: DictationMode) => void;
  onToggleDictation?: () => void;
  onReadBoxAloud?: () => void;
  onFocusBox?: () => void;
  speechSupported?: boolean;
  ttsSupported?: boolean;
}

interface RichTextEditorProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSave: () => void;
  placeholder?: string;
  minHeightClass?: string;
  scrollClass?: string;
  accentColor?: 'blue' | 'salvia';
  baseFontSize?: FontSizeOption;
  onBaseFontSizeChange?: (size: FontSizeOption) => void;
  voice?: EditorVoiceProps;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  id,
  value,
  onChange,
  onSave,
  placeholder = 'Escribe aquí...',
  minHeightClass = 'min-h-[120px]',
  scrollClass = '',
  accentColor = 'blue',
  baseFontSize = '18px',
  onBaseFontSizeChange,
  voice,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastSerializedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);

  const [selectedSize, setSelectedSize] = useState<FontSizeOption>(baseFontSize);
  const [isDirty, setIsDirty] = useState(false);
  const [savedLabel, setSavedLabel] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSize(baseFontSize);
  }, [baseFontSize]);

  useEffect(() => {
    if (!savedLabel) return;
    const timer = window.setTimeout(() => setSavedLabel(null), 5000);
    return () => window.clearTimeout(timer);
  }, [savedLabel]);

  // Only repopulate DOM when value changes externally (e.g. switching topic or inserting citation)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastSerializedRef.current) {
      populateSafeContainer(el, value);
      lastSerializedRef.current = value;
      setIsDirty(false);
    }
  }, [value]);

  // Initial mount population
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    populateSafeContainer(el, value);
    lastSerializedRef.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const captureSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const emitUpdate = () => {
    const el = editorRef.current;
    if (!el) return;
    const serialized = serializeSafeHtml(el);
    lastSerializedRef.current = serialized;
    setIsDirty(true);
    setSavedLabel(null);
    onChange(serialized);
  };

  const runExecCommand = (command: string, commandVal?: string) => {
    restoreSelection();
    document.execCommand(command, false, commandVal);
    captureSelection();
    emitUpdate();
  };

  const toggleHeadingBlock = () => {
    restoreSelection();
    const currentBlock = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
    const nextTag = currentBlock.includes('h3') || currentBlock.includes('h2') ? 'p' : 'h3';
    document.execCommand('formatBlock', false, nextTag);
    if (editorRef.current) {
      editorRef.current.querySelectorAll('h3').forEach((h) => {
        h.className = 'font-sans font-bold text-[15px] text-[#1E3A8A] mt-2 mb-1';
      });
    }
    captureSelection();
    emitUpdate();
  };

  const handleFontSizeChange = (nextSize: FontSizeOption) => {
    setSelectedSize(nextSize);
    restoreSelection();

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed && editorRef.current) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        const span = document.createElement('span');
        span.style.fontSize = nextSize;
        try {
          range.surroundContents(span);
        } catch {
          const extracted = range.extractContents();
          span.appendChild(extracted);
          range.insertNode(span);
        }
        sel.removeAllRanges();
        const after = document.createRange();
        after.selectNodeContents(span);
        sel.addRange(after);
        savedRangeRef.current = after.cloneRange();
        emitUpdate();
        return;
      }
    }

    onBaseFontSizeChange?.(nextSize);
    emitUpdate();
  };

  const handleExplicitSave = () => {
    emitUpdate();
    onSave();
    setIsDirty(false);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setSavedLabel(`Guardado ${hh}:${mm}`);
  };

  const plainPreview = stripHtmlToPlainText(value);
  const isEmpty = plainPreview.trim().length === 0;
  const focusClass =
    accentColor === 'salvia'
      ? 'focus-within:border-salvia'
      : 'focus-within:border-slateBlue';

  return (
    <div className={`rounded-lg border border-slate-200 bg-paper overflow-hidden transition-colors ${focusClass}`}>
      {/* Barra de formato + Botón Guardar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-paperDark/70 border-b border-slate-200">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('bold');
            }}
            title="Negrita (Ctrl+B)"
            aria-label="Aplicar negrita"
            className="px-2 py-1 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 text-xs font-bold flex items-center gap-1 transition-colors"
          >
            <Bold className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Negrita</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('italic');
            }}
            title="Cursiva (Ctrl+I)"
            aria-label="Aplicar cursiva"
            className="p-1.5 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('underline');
            }}
            title="Subrayado (Ctrl+U)"
            aria-label="Aplicar subrayado"
            className="p-1.5 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              toggleHeadingBlock();
            }}
            title="Convertir línea en Título / Párrafo"
            aria-label="Alternar título"
            className="px-2 py-1 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 text-[11px] font-semibold flex items-center gap-1 transition-colors"
          >
            <Heading2 className="w-3.5 h-3.5 text-slateBlue" />
            <span>Título</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('insertUnorderedList');
            }}
            title="Lista con viñetas"
            aria-label="Insertar lista"
            className="p-1.5 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <List className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('insertOrderedList');
            }}
            title="Lista numerada"
            aria-label="Insertar lista numerada"
            className="p-1.5 rounded hover:bg-white text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('undo');
            }}
            title="Deshacer (Ctrl+Z)"
            aria-label="Deshacer"
            className="p-1.5 rounded hover:bg-white text-inkMuted hover:text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runExecCommand('redo');
            }}
            title="Rehacer (Ctrl+Y)"
            aria-label="Rehacer"
            className="p-1.5 rounded hover:bg-white text-inkMuted hover:text-ink border border-transparent hover:border-slate-300 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-slate-300 mx-0.5" />

          <label className="flex items-center gap-1 text-[11px] text-inkMuted pl-1">
            <Type className="w-3.5 h-3.5 text-inkMuted shrink-0" />
            <span className="sr-only">Tamaño de texto</span>
            <select
              value={selectedSize}
              onMouseDown={captureSelection}
              onChange={(e) => handleFontSizeChange(e.target.value as FontSizeOption)}
              aria-label="Tamaño de texto"
              className="text-[11px] font-medium text-ink bg-white border border-slate-300 rounded px-1.5 py-0.5 focus:outline-none focus:border-slateBlue cursor-pointer"
            >
              {FONT_SIZE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {voice && (
            <>
              <div className="h-4 w-px bg-slate-300 mx-0.5" />

              <button
                type="button"
                disabled={voice.isPolishingHere}
                onClick={() => voice.onToggleDictation?.()}
                title={
                  voice.speechSupported === false
                    ? 'Dictado por voz no disponible en este navegador'
                    : voice.isListeningHere
                      ? 'Detener dictado por voz'
                      : 'Dictar por voz en español (es-ES)'
                }
                className={`min-h-[36px] sm:min-h-0 px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-60 ${
                  voice.isListeningHere
                    ? 'bg-red-600 text-white border-red-700 shadow-xs'
                    : voice.isPolishingHere
                      ? 'bg-slateBlueLight text-slateBlue border-slateBlue/30'
                      : 'bg-white text-ink border-slate-300 hover:bg-slateBlueLight hover:text-slateBlue hover:border-slateBlue/30'
                }`}
              >
                {voice.isPolishingHere ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : voice.isListeningHere ? (
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                )}
                <span>
                  {voice.isPolishingHere
                    ? 'Redactando IA...'
                    : voice.isListeningHere
                      ? 'Detener voz'
                      : 'Dictar por voz'}
                </span>
              </button>

              {voice.onChangeDictationMode && (
                <div
                  className="inline-flex items-center bg-white rounded border border-slate-300 p-0.5 text-[10px]"
                  role="group"
                  aria-label="Modo de dictado"
                >
                  <button
                    type="button"
                    onClick={() => voice.onChangeDictationMode?.('direct')}
                    title="Insertar exactamente lo que dictas al final del texto"
                    className={`px-1.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                      voice.dictationMode === 'direct'
                        ? 'bg-slateBlue text-white'
                        : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    Directo
                  </button>
                  <button
                    type="button"
                    onClick={() => voice.onChangeDictationMode?.('ai')}
                    title="Al detener, Gemini pule puntuación, elimina muletillas y redacta en prosa académica"
                    className={`px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-0.5 transition-colors cursor-pointer ${
                      voice.dictationMode === 'ai'
                        ? 'bg-slateBlue text-white'
                        : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>IA</span>
                  </button>
                </div>
              )}

              {voice.onReadBoxAloud && (
                <button
                  type="button"
                  disabled={voice.ttsSupported === false}
                  onClick={() => voice.onReadBoxAloud?.()}
                  title="Leer esta caja en voz alta (es-ES)"
                  className={`min-h-[36px] sm:min-h-0 px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer disabled:opacity-50 ${
                    voice.isReadingHere
                      ? 'bg-salvia text-white border-salvia shadow-xs'
                      : 'bg-white text-ink border-slate-300 hover:bg-salviaLight/60 hover:text-salvia hover:border-salvia/35'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{voice.isReadingHere ? 'Leyendo...' : 'Leer'}</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {savedLabel && (
            <span className="text-[10px] font-mono text-salvia font-semibold flex items-center gap-0.5">
              <Check className="w-3 h-3" />
              <span>{savedLabel}</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleExplicitSave}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              isDirty
                ? 'bg-slateBlue text-white hover:bg-blue-900 shadow-xs'
                : 'bg-white text-salvia border border-salvia/30 hover:bg-salviaLight/40'
            }`}
          >
            {isDirty ? <Save className="w-3 h-3" /> : <Check className="w-3 h-3" />}
            <span>{isDirty ? 'Guardar cambios' : 'Guardar'}</span>
          </button>
        </div>
      </div>

      {/* Indicador en vivo dentro de la caja activa mientras escucha */}
      {voice?.isListeningHere && (
        <div className="px-3 py-2 bg-red-50/90 border-b border-red-200 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
            <div className="min-w-0">
              <span className="font-bold text-red-700 text-[11px] block">
                Escuchando en español (
                {voice.dictationMode === 'ai'
                  ? 'al detener se redactará con IA'
                  : 'inserción directa'}
                ):
              </span>
              <p className="text-xs text-ink truncate">
                {voice.liveTranscript || 'Habla ahora...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => voice.onToggleDictation?.()}
            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <MicOff className="w-3 h-3" />
            <span>Parar</span>
          </button>
        </div>
      )}

      {/* Área editable con soporte de formato y scroll interno */}
      <div className={`relative ${scrollClass}`}>
        {isEmpty && (
          <div className="pointer-events-none absolute top-3 left-3 right-3 text-[13px] font-serif text-slate-400 whitespace-pre-line">
            {placeholder}
          </div>
        )}
        <div
          id={id}
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onFocus={() => voice?.onFocusBox?.()}
          onInput={emitUpdate}
          onKeyUp={captureSelection}
          onMouseUp={captureSelection}
          onBlur={() => {
            captureSelection();
            onSave();
          }}
          style={{ '--editor-font-size': baseFontSize } as React.CSSProperties}
          className={`rich-editor-surface w-full font-serif leading-relaxed p-3 sm:p-4 text-ink focus:outline-none ${minHeightClass}`}
        />
      </div>
    </div>
  );
};
