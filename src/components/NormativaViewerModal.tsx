import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import type { NormativaItem } from '../types';
import { getPdfBlob } from '../utils/pdfStorage';

interface NormativaViewerModalProps {
  item: NormativaItem;
  onClose: () => void;
}

export const NormativaViewerModal: React.FC<NormativaViewerModalProps> = ({
  item,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [blobRef, setBlobRef] = useState<Blob | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    const loadDoc = async () => {
      setLoading(true);
      setTextContent(null);
      setPdfUrl(null);
      setBlobRef(null);

      if (!item.fileId) {
        setLoading(false);
        return;
      }

      try {
        let blob = await getPdfBlob(item.fileId);
        if (!active || !blob) {
          if (active) setLoading(false);
          return;
        }
        const lower = (item.fileName || '').toLowerCase();
        if ((!blob.type || blob.type === 'application/octet-stream') && lower.endsWith('.pdf')) {
          blob = new Blob([blob], { type: 'application/pdf' });
        } else if ((!blob.type || blob.type === 'application/octet-stream') && (lower.endsWith('.docx') || lower.endsWith('.doc'))) {
          blob = new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        }
        setBlobRef(blob);
        const isPdf = blob.type === 'application/pdf' || lower.endsWith('.pdf');
        if (isPdf) {
          createdUrl = URL.createObjectURL(blob);
          setPdfUrl(createdUrl);
        } else {
          try {
            const txt = await blob.text();
            if (active) setTextContent(txt);
          } catch {
            if (active) setTextContent(`[Documento binario: ${item.fileName || 'archivo'}. Utiliza el botón Descargar para abrirlo.]`);
          }
        }
      } catch {
        // Fallback to showing quote & description below
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDoc();

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);

    return () => {
      active = false;
      document.removeEventListener('keydown', handleEsc);
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [item.fileId, item.fileName, onClose]);

  const handleDownload = () => {
    if (!blobRef) return;
    const url = URL.createObjectURL(blobRef);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.fileName || `${item.code}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-paper">
          <div className="min-w-0 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slateBlue shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-ink truncate">
                {item.fileName || item.title}
              </h3>
              <p className="text-[10px] text-inkMuted truncate">
                {item.code} · {item.title}
                {item.fileSize ? ` · ${item.fileSize}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {blobRef && (
              <button
                type="button"
                onClick={handleDownload}
                className="px-2.5 py-1 rounded-lg bg-slateBlueLight text-slateBlue hover:bg-blue-100 border border-slateBlue/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-200 text-inkMuted hover:text-ink cursor-pointer"
              aria-label="Cerrar visor de normativa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto custom-scroll space-y-3 flex-1 text-xs">
          {item.quote?.trim() && (
            <div className="bg-slateBlueLight/40 border border-slateBlue/25 rounded-lg p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slateBlue block">
                Cita / Extracto de referencia
              </span>
              <p className="text-ink font-medium leading-relaxed">{item.quote}</p>
              {item.description && (
                <p className="text-[11px] text-inkMuted">{item.description}</p>
              )}
            </div>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-inkMuted">
              <Loader2 className="w-4 h-4 animate-spin text-slateBlue" />
              <span>Cargando documento almacenado en el navegador...</span>
            </div>
          ) : pdfUrl ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-slateBlueLight text-slateBlue flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-ink">
                  {item.fileName || item.title}
                </h4>
                <p className="text-xs text-inkMuted max-w-md mx-auto leading-relaxed">
                  Los navegadores modernos bloquean la previsualización directa de archivos PDF incrustados por motivos de seguridad. Puedes descargarlo o abrirlo en una nueva pestaña.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const w = window.open(pdfUrl, '_blank');
                    if (!w) {
                      handleDownload();
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-slateBlue hover:bg-blue-900 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Abrir PDF en pestaña nueva</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-salvia" />
                  <span>Descargar al ordenador</span>
                </button>
              </div>
            </div>
          ) : textContent !== null ? (
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-ink bg-paper border border-slate-200 rounded-lg p-3.5 max-h-[52vh] overflow-y-auto custom-scroll">
              {textContent}
            </pre>
          ) : (
            <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-paper text-center text-inkMuted">
              Este documento corresponde a una referencia normativa integrada del currículo oficial de Navarra.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
