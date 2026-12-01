import React from 'react';
import { Printer, X } from 'lucide-react';
import { SPECIALTIES } from '../data/initialData';
import type { SpecialtyId, TopicItem } from '../types';
import { countWords } from '../utils/probability';
import { SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';

interface TopicPrintPreviewModalProps {
  topic: TopicItem;
  specialty: SpecialtyId;
  onClose: () => void;
}

export const TopicPrintPreviewModal: React.FC<TopicPrintPreviewModalProps> = ({
  topic,
  specialty,
  onClose,
}) => {
  const specialtyObj = SPECIALTIES.find((s) => s.id === specialty) ?? SPECIALTIES[0];
  const effectiveBody = stripHtmlToPlainText(topic.body).trim()
    ? topic.body
    : topic.jsonContent ?? '';
  const totalWords =
    countWords(topic.intro) + countWords(effectiveBody) + countWords(topic.conclusion);

  return (
    <>
      <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-paper">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink truncate">
                Vista Previa de Examen (2 Caras A4) · Tema {topic.number}: {topic.title}
              </h3>
              <p className="text-[11px] text-inkMuted">
                {totalWords} palabras totales · {specialtyObj.label} · Formato maquetado para guardar como PDF
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir / Guardar PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-inkMuted cursor-pointer"
                aria-label="Cerrar vista previa"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-6 overflow-y-auto space-y-5 font-serif text-sm leading-relaxed text-ink bg-slate-50">
            <div className="bg-white border border-slate-200 p-6 rounded-lg shadow-xs space-y-3">
              <div className="border-b border-slate-200 pb-2 flex justify-between items-baseline gap-2">
                <span className="font-sans text-xs font-bold text-slateBlue uppercase">
                  Cara 1 · OpoNavarra Studio
                </span>
                <span className="font-mono text-[11px] text-inkMuted">{specialtyObj.shortLabel}</span>
              </div>
              <h4 className="font-sans text-base font-bold text-ink">
                Tema {topic.number}: {topic.title}
              </h4>
              <p className="text-xs font-sans font-bold text-slateBlue uppercase tracking-wider">
                Introducción
              </p>
              <SafeRichTextView value={topic.intro} />
              <p className="text-xs font-sans font-bold text-salvia uppercase tracking-wider pt-2">
                Desarrollo Científico
              </p>
              <SafeRichTextView value={effectiveBody} />
            </div>

            <div className="bg-white border border-slate-200 p-6 rounded-lg shadow-xs space-y-3">
              <div className="border-b border-slate-200 pb-2 flex justify-between items-baseline">
                <span className="font-sans text-xs font-bold text-slateBlue uppercase">
                  Cara 2 · Cierre y Didáctica Foral
                </span>
                <span className="font-mono text-[11px] text-inkMuted">{topic.normativaCode}</span>
              </div>
              <p className="text-xs font-sans font-bold text-slateBlue uppercase tracking-wider">
                Conclusión y Trasposición Didáctica en Navarra
              </p>
              <SafeRichTextView value={topic.conclusion} />
              {topic.mnemonics.length > 0 && (
                <div className="pt-3 border-t border-slate-200">
                  <p className="text-xs font-sans font-bold text-amberAlert uppercase tracking-wider mb-1.5">
                    Esquema Mnemotécnico de Repaso
                  </p>
                  <ul className="list-disc pl-5 text-xs space-y-1">
                    {topic.mnemonics.map((m) => (
                      <li key={m.id}>
                        <strong>{m.title}:</strong> {m.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Contenido oculto en pantalla, visible únicamente al imprimir PDF (2 caras) */}
      <div className="hidden print-only-sheet font-serif text-sm leading-relaxed text-slate-900 space-y-4">
        <div className="border-b border-slate-300 pb-2 flex justify-between items-baseline gap-3">
          <strong className="font-sans text-sm">
            TEMA {topic.number}: {topic.title}
          </strong>
          <span className="font-sans text-xs text-slate-600 shrink-0">{specialtyObj.label}</span>
        </div>
        <div>
          <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
            1. Introducción
          </h4>
          <SafeRichTextView value={topic.intro} />
        </div>
        <div>
          <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
            2. Desarrollo
          </h4>
          <SafeRichTextView value={effectiveBody} />
        </div>
        <div className="print-page-break pt-2">
          <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
            3. Conclusión y Trasposición Didáctica en Navarra ({topic.normativaCode})
          </h4>
          <SafeRichTextView value={topic.conclusion} />
        </div>
        {topic.mnemonics.length > 0 && (
          <div className="pt-3 border-t border-slate-300">
            <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
              4. Reglas Mnemotécnicas
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              {topic.mnemonics.map((m) => (
                <li key={m.id}>
                  <strong>{m.title}:</strong> {m.detail}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
};
