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

const ALLOWED_FONT_SIZES = new Set(['12px', '14px', '16px', '19px']);

export type FontSizeOption = '12px' | '14px' | '16px' | '19px';

const FONT_SIZE_OPTIONS: Array<{ value: FontSizeOption; label: string }> = [
  { value: '12px', label: 'Pequeño (12px)' },
  { value: '14px', label: 'Normal (14px)' },
  { value: '16px', label: 'Grande (16px)' },
  { value: '19px', label: 'Título (19px)' },
];

function looksLikeHtml(value: string): boolean {
  if (typeof value !== 'string') return false;
  return /<\/?(p|div|br|b|strong|i|em|u|h1|h2|h3|ul|ol|li|span)\b/i.test(value);
}

export function stripHtmlToPlainText(value: string): string {
  if (typeof value !== 'string' || !value) return '';
  if (!looksLikeHtml(value)) return value;

  if (typeof DOMParser === 'undefined') {
    return value
      .replace(/<\/(p|div|h1|h2|h3|li)>/gi, '\n')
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
        tag === 'LI';

      if (tag === 'LI') {
        lines.push('- ');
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
      .replace(/<\/(p|div|h1|h2|h3|li)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
  }
}

function buildElementFromPlainText(doc: Document, text: string): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  const paragraphs = text.split('\n');
  paragraphs.forEach((line) => {
    const p = doc.createElement('p');
    if (line.trim() === '') {
      p.appendChild(doc.createElement('br'));
    } else {
      p.textContent = line;
    }
    fragment.appendChild(p);
  });
  return fragment;
}

function sanitizeNode(sourceNode: Node, targetDoc: Document): Node | null {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(sourceNode.textContent ?? '');
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const sourceEl = sourceNode as HTMLElement;
  const tag = sourceEl.tagName.toUpperCase();

  let targetTag: string | null = null;
  if (tag === 'B' || tag === 'STRONG') targetTag = 'strong';
  else if (tag === 'I' || tag === 'EM') targetTag = 'em';
  else if (tag === 'U') targetTag = 'u';
  else if (tag === 'H1' || tag === 'H2' || tag === 'H3') targetTag = 'h3';
  else if (tag === 'P' || tag === 'DIV') targetTag = 'p';
  else if (tag === 'BR') targetTag = 'br';
  else if (tag === 'UL' || tag === 'OL') targetTag = tag.toLowerCase();
  else if (tag === 'LI') targetTag = 'li';
  else if (tag === 'SPAN' || tag === 'FONT') targetTag = 'span';

  if (!targetTag) {
    const frag = targetDoc.createDocumentFragment();
    sourceEl.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, targetDoc);
      if (cleanChild) frag.appendChild(cleanChild);
    });
    return frag;
  }

  const cleanEl = targetDoc.createElement(targetTag);

  if (targetTag === 'h3') {
    cleanEl.className = 'font-sans font-bold text-[15px] text-[#1E3A8A] mt-2 mb-1';
  } else if (targetTag === 'ul') {
    cleanEl.className = 'list-disc pl-5 my-1 space-y-0.5';
  } else if (targetTag === 'ol') {
    cleanEl.className = 'list-decimal pl-5 my-1 space-y-0.5';
  } else if (targetTag === 'span') {
    const rawSize = sourceEl.style?.fontSize;
    if (ALLOWED_FONT_SIZES.has(rawSize)) {
      cleanEl.style.fontSize = rawSize;
    }
  }

  if (targetTag !== 'br') {
    sourceEl.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, targetDoc);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    });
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

  if (!looksLikeHtml(value) || typeof DOMParser === 'undefined') {
    return <div className={`whitespace-pre-line ${className}`}>{value}</div>;
  }

  let parsedBody: HTMLElement | null = null;
  try {
    parsedBody = new DOMParser().parseFromString(value, 'text/html').body;
  } catch {
    return <div className={`whitespace-pre-line ${className}`}>{stripHtmlToPlainText(value)}</div>;
  }

  const renderNode = (node: Node, key: string): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    const children = Array.from(el.childNodes).map((child, idx) =>
      renderNode(child, `${key}-${idx}`)
    );

    if (tag === 'BR') return <br key={key} />;
    if (tag === 'B' || tag === 'STRONG') return <strong key={key}>{children}</strong>;
    if (tag === 'I' || tag === 'EM') return <em key={key}>{children}</em>;
    if (tag === 'U') return <u key={key}>{children}</u>;
    if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
      return (
        <h4
          key={key}
          className="font-sans font-bold text-[14px] text-slateBlue mt-2 mb-1"
        >
          {children}
        </h4>
      );
    }
    if (tag === 'UL') {
      return (
        <ul key={key} className="list-disc pl-5 my-1 space-y-0.5">
          {children}
        </ul>
      );
    }
    if (tag === 'OL') {
      return (
        <ol key={key} className="list-decimal pl-5 my-1 space-y-0.5">
          {children}
        </ol>
      );
    }
    if (tag === 'LI') return <li key={key}>{children}</li>;
    if (tag === 'SPAN' || tag === 'FONT') {
      const size = el.style && ALLOWED_FONT_SIZES.has(el.style.fontSize) ? el.style.fontSize : undefined;
      return (
        <span key={key} style={size ? { fontSize: size } : undefined}>
          {children}
        </span>
      );
    }
    return (
      <p key={key} className="mb-1.5 last:mb-0">
        {children}
      </p>
    );
  };

  return (
    <div className={className}>
      {Array.from(parsedBody.childNodes).map((node, idx) =>
        renderNode(node, `rt-${idx}`)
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
  baseFontSize = '14px',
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
