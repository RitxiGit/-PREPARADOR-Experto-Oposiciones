import React, { useState } from 'react';
import { Check, FileDown, X } from 'lucide-react';
import { SPECIALTIES } from '../data/initialData';
import type { SpecialtyId, TopicItem } from '../types';
import { downloadTopicAsPdf } from '../utils/exporters';
import { countWords } from '../utils/probability';
import { SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';
import { cleanTopicContentArtifacts, ensureLegislativeIntro, reorderIntroReusableFirst } from '../utils/topicHelpers';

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
  const [downloaded, setDownloaded] = useState(false);

  const specialtyObj = SPECIALTIES.find((s) => s.id === specialty) ?? SPECIALTIES[0];
  const rawBody = stripHtmlToPlainText(topic.body).trim()
    ? topic.body
    : topic.jsonContent ?? '';
  const effectiveBody = cleanTopicContentArtifacts(rawBody);
  const safeIntro = ensureLegislativeIntro(
    reorderIntroReusableFirst(cleanTopicContentArtifacts(topic.intro)),
    {
      number: topic.number,
      title: topic.title,
      block: topic.block,
      hasBodyContent: Boolean(stripHtmlToPlainText(effectiveBody).trim()),
    }
  );
  const safeConclusion = cleanTopicContentArtifacts(topic.conclusion);
  const hasIntro = stripHtmlToPlainText(safeIntro).trim().length > 0;
  const hasBody = stripHtmlToPlainText(effectiveBody).trim().length > 0;
  const hasConclusion = stripHtmlToPlainText(safeConclusion).trim().length > 0;

  const totalWords =
    countWords(safeIntro) + countWords(effectiveBody) + countWords(safeConclusion);

  const handleDownloadPdf = () => {
    downloadTopicAsPdf(topic, specialtyObj.label);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 4000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-paper">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink truncate">
              Vista previa PDF · Tema {topic.number}: {topic.title}
            </h3>
            <p className="text-[11px] text-inkMuted">
              {totalWords} palabras totales · {specialtyObj.label} · Bloque: {topic.block}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {downloaded ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <FileDown className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{downloaded ? 'PDF descargado' : 'Descargar PDF'}</span>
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

        <div className="p-4 sm:p-6 overflow-y-auto custom-scroll font-serif text-sm leading-relaxed text-ink bg-slate-50">
          <div className="bg-white border border-slate-200 p-6 sm:p-8 rounded-xl shadow-xs space-y-5">
            <div className="border-b border-slate-200 pb-3 flex flex-wrap justify-between items-baseline gap-2">
              <div className="space-y-0.5">
                <span className="font-sans text-[11px] font-bold text-slateBlue uppercase tracking-wider block">
                  {specialtyObj.label} · Bloque: {topic.block}
                </span>
                <h4 className="font-sans text-base sm:text-lg font-bold text-ink">
                  Tema {topic.number}: {topic.title}
                </h4>
              </div>
              <span className="font-mono text-[11px] text-inkMuted">{topic.normativaCode}</span>
            </div>

            <section className="space-y-1.5">
              <h5 className="font-sans text-xs font-bold text-slateBlue uppercase tracking-wider">
                1. Introducción
              </h5>
              {hasIntro ? (
                <SafeRichTextView value={safeIntro} />
              ) : (
                <p className="text-xs italic text-inkMuted font-sans">
                  (Sin contenido en Caja 1)
                </p>
              )}
            </section>

            <section className="space-y-1.5 pt-2 border-t border-slate-100">
              <h5 className="font-sans text-xs font-bold text-salvia uppercase tracking-wider">
                2. Desarrollo
              </h5>
              {hasBody ? (
                <SafeRichTextView value={effectiveBody} />
              ) : (
                <p className="text-xs italic text-inkMuted font-sans">
                  (Sin contenido en Caja 2)
                </p>
              )}
            </section>

            <section className="space-y-1.5 pt-2 border-t border-slate-100">
              <h5 className="font-sans text-xs font-bold text-slateBlue uppercase tracking-wider">
                3. Conclusión
              </h5>
              {hasConclusion ? (
                <SafeRichTextView value={safeConclusion} />
              ) : (
                <p className="text-xs italic text-inkMuted font-sans">
                  (Sin contenido en Caja 3)
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
