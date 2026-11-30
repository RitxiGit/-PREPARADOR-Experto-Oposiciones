import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, ExternalLink, FileText, Link2, Upload, X } from 'lucide-react';
import type { SourcePdfItem, TopicItem } from '../types';
import { getPdfBlob, savePdfBlob } from '../utils/pdfStorage';

interface PdfBookmarkModalProps {
  topic: TopicItem;
  initialSourceId?: string | null;
  masterGuideName: string | null;
  onUpdateTopic: (topicId: string, patch: Partial<TopicItem>) => void;
  onClose: () => void;
}

function parseFirstPageFromString(pages: string | undefined): number {
  if (!pages) return 1;
  const match = pages.match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : 1;
}

export const PdfBookmarkModal: React.FC<PdfBookmarkModalProps> = ({
  topic,
  initialSourceId = null,
  masterGuideName,
  onUpdateTopic,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    initialSourceId ?? topic.sources[0]?.id ?? 'master-link'
  );

  const activeSource: SourcePdfItem | undefined = topic.sources.find(
    (s) => s.id === selectedSourceId
  );

  const [pageInput, setPageInput] = useState<number>(
    activeSource?.startPage ??
      topic.pdfStartPage ??
      parseFirstPageFromString(activeSource?.pages)
  );
  const [bookmarkInput, setBookmarkInput] = useState<string>(
    activeSource?.bookmark ?? topic.pdfBookmark ?? ''
  );
  const [navigationMode, setNavigationMode] = useState<'page' | 'bookmark'>('page');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [jumpKey, setJumpKey] = useState(0);

  useEffect(() => {
    const src = topic.sources.find((s) => s.id === selectedSourceId);
    if (src) {
      setPageInput(src.startPage ?? parseFirstPageFromString(src.pages));
      setBookmarkInput(src.bookmark ?? topic.pdfBookmark ?? '');
    } else {
      setPageInput(topic.pdfStartPage ?? 1);
      setBookmarkInput(topic.pdfBookmark ?? '');
    }
  }, [selectedSourceId, topic.sources, topic.pdfStartPage, topic.pdfBookmark]);

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;
    setLoadingPdf(true);

    async function loadBlob() {
      let blob: Blob | null = null;
      if (activeSource) {
        if (activeSource.usesMasterGuide) {
          blob = await getPdfBlob('master-guide');
        } else {
          blob = await getPdfBlob(activeSource.id);
        }
      }
      if (!blob && (selectedSourceId === 'master-link' || activeSource?.usesMasterGuide)) {
        blob = await getPdfBlob('master-guide');
      }

      if (!active) return;
      if (blob) {
        currentUrl = URL.createObjectURL(blob);
        setBlobUrl(currentUrl);
      } else {
        setBlobUrl(null);
      }
      setLoadingPdf(false);
    }

    void loadBlob();

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [activeSource, selectedSourceId]);

  const handleSaveBookmarkMetadata = (nextPage: number, nextBookmark: string) => {
    const safePage = Math.max(1, Math.floor(nextPage || 1));
    if (activeSource) {
      onUpdateTopic(topic.id, {
        pdfStartPage: safePage,
        pdfBookmark: nextBookmark.trim() || undefined,
        sources: topic.sources.map((s) =>
          s.id === activeSource.id
            ? {
                ...s,
                startPage: safePage,
                bookmark: nextBookmark.trim() || undefined,
                pages: `Pág ${safePage}`,
              }
            : s
        ),
      });
    } else {
      onUpdateTopic(topic.id, {
        pdfStartPage: safePage,
        pdfBookmark: nextBookmark.trim() || undefined,
      });
    }
    setJumpKey((k) => k + 1);
  };

  const handleAttachPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetId = activeSource ? activeSource.id : `src-${Date.now()}`;
    await savePdfBlob(targetId, file);

    if (activeSource) {
      onUpdateTopic(topic.id, {
        pdfStartPage: pageInput,
        pdfBookmark: bookmarkInput.trim() || undefined,
        sources: topic.sources.map((s) =>
          s.id === activeSource.id
            ? {
                ...s,
                name: file.name,
                hasLocalFile: true,
                usesMasterGuide: false,
                startPage: pageInput,
                bookmark: bookmarkInput.trim() || undefined,
                pages: `Pág ${pageInput}`,
              }
            : s
        ),
      });
    } else {
      const newSrc: SourcePdfItem = {
        id: targetId,
        name: file.name,
        pages: `Pág ${pageInput}`,
        startPage: pageInput,
        bookmark: bookmarkInput.trim() || undefined,
        hasLocalFile: true,
      };
      onUpdateTopic(topic.id, {
        pdfStartPage: pageInput,
        pdfBookmark: bookmarkInput.trim() || undefined,
        sources: [...topic.sources, newSrc],
      });
      setSelectedSourceId(targetId);
    }
    setJumpKey((k) => k + 1);
    e.target.value = '';
  };

  const handleLinkToMasterPdf = async () => {
    if (!masterGuideName) return;
    if (activeSource) {
      onUpdateTopic(topic.id, {
        pdfStartPage: pageInput,
        pdfBookmark: bookmarkInput.trim() || undefined,
        sources: topic.sources.map((s) =>
          s.id === activeSource.id
            ? {
                ...s,
                name: masterGuideName,
                usesMasterGuide: true,
                startPage: pageInput,
                bookmark: bookmarkInput.trim() || undefined,
                pages: `Pág ${pageInput}`,
              }
            : s
        ),
      });
    } else {
      const newId = `src-master-${Date.now()}`;
      onUpdateTopic(topic.id, {
        pdfStartPage: pageInput,
        pdfBookmark: bookmarkInput.trim() || undefined,
        sources: [
          ...topic.sources,
          {
            id: newId,
            name: masterGuideName,
            pages: `Pág ${pageInput}`,
            startPage: pageInput,
            bookmark: bookmarkInput.trim() || undefined,
            usesMasterGuide: true,
          },
        ],
      });
      setSelectedSourceId(newId);
    }
    setJumpKey((k) => k + 1);
  };

  const hashFragment =
    navigationMode === 'bookmark' && bookmarkInput.trim()
      ? `#nameddest=${encodeURIComponent(bookmarkInput.trim())}`
      : `#page=${Math.max(1, pageInput)}`;

  const iframeSrc = blobUrl ? `${blobUrl}${hashFragment}` : null;

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-4 py-3 border-b border-slate-200 bg-paper flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold bg-slateBlue text-white px-2 py-0.5 rounded">
                TEMA {topic.number}
              </span>
              <h3 className="text-sm font-bold text-ink truncate">
                Acceso Directo a PDF y Marcador · {topic.title}
              </h3>
            </div>
            <p className="text-[11px] text-inkMuted mt-0.5">
              Salta exactamente a la página o marcador interno de tu PDF para consultar el tema oficial.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-inkMuted hover:text-ink shrink-0"
            aria-label="Cerrar visor PDF"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de controles de página / marcador / documento */}
        <div className="px-4 py-2.5 bg-paperDark/60 border-b border-slate-200 flex flex-wrap items-end gap-2.5 text-xs">
          {topic.sources.length > 0 && (
            <div className="min-w-[170px] flex-1">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">
                Documento PDF vinculado
              </label>
              <select
                value={selectedSourceId}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-ink focus:outline-none focus:border-slateBlue"
              >
                {topic.sources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name} ({src.pages})
                  </option>
                ))}
                {masterGuideName && (
                  <option value="master-link">Temario Diagnóstico: {masterGuideName}</option>
                )}
              </select>
            </div>
          )}

          <div className="w-24">
            <label className="block text-[10px] font-bold text-inkMuted mb-1">
              N.º Página
            </label>
            <input
              type="number"
              min={1}
              value={pageInput}
              onChange={(e) => setPageInput(Math.max(1, Number(e.target.value) || 1))}
              className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md px-2 py-1.5 text-center font-bold text-slateBlue"
            />
          </div>

          <div className="min-w-[160px] flex-1">
            <label className="block text-[10px] font-bold text-inkMuted mb-1">
              Marcador PDF (opcional)
            </label>
            <input
              type="text"
              placeholder="Ej: Tema_04 o Relieve"
              value={bookmarkInput}
              onChange={(e) => setBookmarkInput(e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-ink"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setNavigationMode('page');
                handleSaveBookmarkMetadata(pageInput, bookmarkInput);
              }}
              className="px-3 py-1.5 bg-slateBlue hover:bg-blue-900 text-white rounded-md font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ir a pág. {pageInput}</span>
            </button>

            {bookmarkInput.trim() && (
              <button
                type="button"
                onClick={() => {
                  setNavigationMode('bookmark');
                  handleSaveBookmarkMetadata(pageInput, bookmarkInput);
                }}
                className="px-3 py-1.5 bg-salvia hover:bg-emerald-800 text-white rounded-md font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Ir al marcador</span>
              </button>
            )}
          </div>
        </div>

        {/* Cuerpo del visor PDF */}
        <div className="p-4 flex-1 overflow-y-auto bg-slate-50">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={(e) => void handleAttachPdfFile(e)}
            className="hidden"
          />

          {loadingPdf ? (
            <div className="h-[52vh] flex items-center justify-center text-xs text-inkMuted">
              Cargando documento PDF...
            </div>
          ) : iframeSrc ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-inkMuted px-1 flex-wrap gap-2">
                <span className="font-mono">
                  Enlace activo:{' '}
                  <strong className="text-slateBlue">{hashFragment}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-slateBlue font-semibold hover:underline flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>Cambiar archivo PDF</span>
                </button>
              </div>
              <iframe
                key={`${iframeSrc}-${jumpKey}`}
                src={iframeSrc}
                title={`Visor PDF Tema ${topic.number}`}
                className="w-full h-[54vh] rounded-xl border border-slate-300 bg-white shadow-xs"
              />
            </div>
          ) : (
            <div className="h-[46vh] flex flex-col items-center justify-center text-center p-6 bg-white rounded-xl border border-dashed border-slate-300 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slateBlueLight text-slateBlue flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div className="max-w-md space-y-1">
                <h4 className="text-sm font-bold text-ink">
                  {activeSource
                    ? `Vincula el archivo local "${activeSource.name}"`
                    : 'Vincula tu archivo PDF para abrir este tema'}
                </h4>
                <p className="text-xs text-inkMuted leading-relaxed">
                  Guarda tu PDF una sola vez en el navegador (100% local en IndexedDB). Al pulsar este enlace, el visor abrirá directamente la{' '}
                  <strong>página {pageInput}</strong>
                  {bookmarkInput.trim() ? ` o el marcador "${bookmarkInput.trim()}"` : ''}.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Seleccionar PDF desde mi equipo</span>
                </button>
                {masterGuideName && (
                  <button
                    type="button"
                    onClick={() => void handleLinkToMasterPdf()}
                    className="px-4 py-2 bg-salviaLight text-salvia border border-salvia/30 hover:bg-emerald-100 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Usar PDF de Diagnóstico ({masterGuideName})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
