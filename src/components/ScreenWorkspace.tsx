import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { TopicPrintPreviewModal } from './TopicPrintPreviewModal';
import { SPECIALTIES } from '../data/initialData';
import type {
  AiFeedbackResult,
  NormativaItem,
  SpecialtyId,
  TopicItem,
  TopicStatus,
  TopicVersion,
} from '../types';
import { downloadTopicAsDocx } from '../utils/exporters';
import { deletePdfBlob, getPdfBlob, savePdfBlob } from '../utils/pdfStorage';
import { summarizePdfIntoTopicBoxes } from '../utils/pdfSummarize';
import { countWords } from '../utils/probability';
import { RichTextEditor, SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';
import { parseTopicsJsonFile } from '../utils/syllabusParser';
import { InfoButton } from './InfoButton';

interface ScreenWorkspaceProps {
  topic: TopicItem;
  allTopics: TopicItem[];
  specialty: SpecialtyId;
  normativa: NormativaItem[];
  onSelectTopic: (topicId: string) => void;
  onUpdateTopic: (topicId: string, patch: Partial<TopicItem>) => void;
  onSaveNow: () => void;
  onOpenPdfModal: (topicId: string, sourceId?: string | null) => void;
  onBackToDashboard: () => void;
  onGoToBlankSheet: (topicId: string) => void;
}

export const ScreenWorkspace: React.FC<ScreenWorkspaceProps> = ({
  topic,
  allTopics,
  specialty,
  normativa,
  onSelectTopic,
  onUpdateTopic,
  onSaveNow,
  onOpenPdfModal,
  onBackToDashboard,
  onGoToBlankSheet,
}) => {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const summarizePdfInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiFeedbackResult | null>(null);
  const [mnemonicLoading, setMnemonicLoading] = useState(false);
  const [pdfSummarizing, setPdfSummarizing] = useState(false);
  const [globalSavedToast, setGlobalSavedToast] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);

  const [showAddMnemonic, setShowAddMnemonic] = useState(false);
  const [newMnemonicTitle, setNewMnemonicTitle] = useState('');
  const [newMnemonicDetail, setNewMnemonicDetail] = useState('');

  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [docxExporting, setDocxExporting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [expandedEditor, setExpandedEditor] = useState(false);

  useEffect(() => {
    if (!downloadNotice) return;
    const timer = window.setTimeout(() => setDownloadNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [downloadNotice]);

  useEffect(() => {
    if (!versionNotice) return;
    const timer = window.setTimeout(() => setVersionNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [versionNotice]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  const specialtyObj = SPECIALTIES.find((s) => s.id === specialty) ?? SPECIALTIES[0];
  const verifiedNormativa = normativa.filter((n) => n.verified);
  const visibleNormativa =
    verifiedNormativa.length > 0 ? verifiedNormativa.slice(0, 3) : normativa.slice(0, 2);

  const introWords = countWords(topic.intro);
  const bodyWords = countWords(topic.body);
  const conclusionWords = countWords(topic.conclusion);
  const totalWords = introWords + bodyWords + conclusionWords;
  const targetWords = 750;
  const ratioPercent = Math.min(100, Number(((totalWords / targetWords) * 100).toFixed(1)));

  const extensionStatus =
    totalWords >= 650 && totalWords <= 850
      ? { label: `${ratioPercent}% ÓPTIMO`, cls: 'text-salvia bg-salviaLight border-salvia/30', bar: 'bg-salvia' }
      : totalWords > 850
        ? { label: `${ratioPercent}% DENSO`, cls: 'text-amberAlert bg-amberLight border-amberAlert/30', bar: 'bg-amberAlert' }
        : { label: `${ratioPercent}% EN CURSO`, cls: 'text-slateBlue bg-slateBlueLight border-slateBlue/30', bar: 'bg-slateBlue' };

  const handleCopyQuote = async (id: string, quote: string) => {
    try {
      await navigator.clipboard.writeText(quote);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  };

  const handleInsertQuoteIntoConclusion = (code: string) => {
    const plainConclusion = stripHtmlToPlainText(topic.conclusion);
    if (plainConclusion.includes(code)) return;

    const snippet = `En consonancia con ${code}, esta propuesta consolida el enfoque competencial en el aula navarra.`;
    const nextConclusion = topic.conclusion.includes('</p>')
      ? `${topic.conclusion}<p>${snippet}</p>`
      : `${topic.conclusion.trim()}\n${snippet}`;

    onUpdateTopic(topic.id, {
      conclusion: nextConclusion,
      lastModified: 'ahora',
    });
    onSaveNow();
  };

  const handleGlobalSave = () => {
    onSaveNow();
    setGlobalSavedToast(true);
    window.setTimeout(() => setGlobalSavedToast(false), 5000);
  };

  const handleRequestAiFeedback = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/gemini/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicNumber: topic.number,
          topicTitle: topic.title,
          specialty: specialtyObj.label,
          intro: stripHtmlToPlainText(topic.intro),
          body: stripHtmlToPlainText(topic.body),
          conclusion: stripHtmlToPlainText(topic.conclusion),
          normativaList: visibleNormativa.map((n) => n.code),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo obtener respuesta del servicio IA.');
      }
      setAiFeedback(data as AiFeedbackResult);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Error al solicitar feedback IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestMnemonic = async () => {
    setMnemonicLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/gemini/mnemonic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicNumber: topic.number,
          topicTitle: topic.title,
          specialty: specialtyObj.label,
          body: stripHtmlToPlainText(topic.body),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar mnemotecnia.');
      }
      const generated = Array.isArray(data.mnemonics) ? data.mnemonics : [];
      if (generated.length > 0) {
        const added = generated.map(
          (item: { title: string; detail: string }, idx: number) => ({
            id: `mn-ai-${Date.now()}-${idx}`,
            title: item.title,
            detail: item.detail,
          })
        );
        onUpdateTopic(topic.id, {
          mnemonics: [...topic.mnemonics, ...added],
          lastModified: 'ahora',
        });
        onSaveNow();
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Error al generar mnemotecnia.');
    } finally {
      setMnemonicLoading(false);
    }
  };

  const handleAddPdfSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const newId = `src-${Date.now()}`;
    await savePdfBlob(newId, file, file.name, topic.id);
    onUpdateTopic(topic.id, {
      sources: [
        ...topic.sources,
        {
          id: newId,
          name: file.name,
          pages: file.name.toLowerCase().endsWith('.json') ? 'JSON' : `Pág ${topic.pdfStartPage ?? 1}`,
          startPage: topic.pdfStartPage ?? 1,
          hasLocalFile: true,
        },
      ],
      lastModified: 'ahora',
    });
    onSaveNow();
    e.target.value = '';
  };

  const handleAddManualMnemonic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMnemonicTitle.trim() || !newMnemonicDetail.trim()) return;
    onUpdateTopic(topic.id, {
      mnemonics: [
        ...topic.mnemonics,
        {
          id: `mn-${Date.now()}`,
          title: newMnemonicTitle.trim(),
          detail: newMnemonicDetail.trim(),
        },
      ],
      lastModified: 'ahora',
    });
    onSaveNow();
    setNewMnemonicTitle('');
    setNewMnemonicDetail('');
    setShowAddMnemonic(false);
  };

  const handleExportDocx = async () => {
    setDocxExporting(true);
    try {
      await downloadTopicAsDocx(topic, specialtyObj.shortLabel);
      setDownloadNotice(`Archivo Word (.docx) del Tema ${topic.number} descargado correctamente.`);
    } finally {
      setDocxExporting(false);
    }
  };

  const formatTimestamp = () =>
    new Date().toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

  const runSummarizeOnBlob = async (file: Blob, fileName: string, newSourceId?: string) => {
    setPdfSummarizing(true);
    setAiError(null);
    setVersionNotice(null);
    try {
      const normativaCodes =
        visibleNormativa.length > 0
          ? visibleNormativa.map((n) => n.code)
          : ['DF 67/2022', 'OF 64/2022', 'DF 72/2021'];

      if (fileName.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        const jsonText = await file.text();
        const parsedList = parseTopicsJsonFile(jsonText, fileName, topic.normativaCode);
        const match =
          parsedList?.find((p) => p.number === topic.number) ?? parsedList?.[0];
        if (match) {
          const existingVersions = topic.versions ?? [];
          const nextVersions = [...existingVersions];
          const jsonVer: TopicVersion = {
            id: `ver-json-${Date.now()}`,
            label: `v${nextVersions.length + 1} · Importado JSON`,
            createdAt: formatTimestamp(),
            intro: match.intro,
            body: match.body,
            conclusion: match.conclusion,
          };
          nextVersions.push(jsonVer);

          onUpdateTopic(topic.id, {
            intro: match.intro,
            body: match.body,
            conclusion: match.conclusion,
            mnemonics: match.mnemonics.length > 0 ? match.mnemonics : topic.mnemonics,
            normativaCode: match.normativaCode || topic.normativaCode,
            aulaApplication: match.aulaApplication || topic.aulaApplication,
            tribunalTip: match.tribunalTip || topic.tribunalTip,
            versions: nextVersions,
            sources: newSourceId
              ? [
                  ...topic.sources,
                  { id: newSourceId, name: fileName, pages: 'JSON', hasLocalFile: true },
                ]
              : topic.sources,
            lastModified: 'ahora',
          });
          onSaveNow();
          setVersionNotice(
            `Cajas 1–4 completadas desde el archivo JSON "${fileName}".`
          );
          return;
        }
      }

      const result = await summarizePdfIntoTopicBoxes({
        file,
        fileName,
        specialty: specialtyObj.label,
        normativaList: normativaCodes,
        fallbackNumber: topic.number,
      });

      const existingVersions = topic.versions ?? [];
      const nextVersions = [...existingVersions];

      // Preserve current user work as a snapshot before replacing with the AI summary
      const hasCurrentText =
        stripHtmlToPlainText(topic.intro).trim().length > 0 ||
        stripHtmlToPlainText(topic.body).trim().length > 0 ||
        stripHtmlToPlainText(topic.conclusion).trim().length > 0;

      const matchesAnySaved = existingVersions.some(
        (v) =>
          v.intro === topic.intro &&
          v.body === topic.body &&
          v.conclusion === topic.conclusion
      );

      if (hasCurrentText && !matchesAnySaved) {
        nextVersions.push({
          id: `ver-prev-${Date.now()}`,
          label: `v${nextVersions.length + 1} · Borrador previo`,
          createdAt: formatTimestamp(),
          intro: topic.intro,
          body: topic.body,
          conclusion: topic.conclusion,
        });
      }

      const aiVersion: TopicVersion = {
        id: `ver-ai-${Date.now()}`,
        label: `v${nextVersions.length + 1} · Resumen IA Normativa`,
        createdAt: formatTimestamp(),
        intro: result.intro,
        body: result.body,
        conclusion: result.conclusion,
      };
      nextVersions.push(aiVersion);

      const newMnemonics = (result.mnemonics ?? []).map((m, idx) => ({
        id: `mn-ai-pdf-${Date.now()}-${idx}`,
        title: m.title,
        detail: m.detail,
      }));

      const nextSources = newSourceId
        ? [
            ...topic.sources,
            {
              id: newSourceId,
              name: fileName,
              pages: `Pág ${topic.pdfStartPage ?? 1}`,
              startPage: topic.pdfStartPage ?? 1,
              hasLocalFile: true,
            },
          ]
        : topic.sources;

      onUpdateTopic(topic.id, {
        intro: result.intro,
        body: result.body,
        conclusion: result.conclusion,
        mnemonics: newMnemonics.length > 0 ? newMnemonics : topic.mnemonics,
        normativaCode: result.normativaCode || topic.normativaCode,
        aulaApplication: result.aulaApplication || topic.aulaApplication,
        tribunalTip: result.tribunalTip || topic.tribunalTip,
        versions: nextVersions,
        sources: nextSources,
        status: 'ready',
        lastModified: 'ahora',
      });
      onSaveNow();
      setVersionNotice(
        `Cajas 1–4 completadas desde "${fileName}". Guardado como "${aiVersion.label}".`
      );
    } catch (err: unknown) {
      setAiError(
        err instanceof Error ? err.message : 'No se pudo procesar el archivo.'
      );
    } finally {
      setPdfSummarizing(false);
    }
  };

  const handleAutoSummarizeFromExistingOrUpload = async () => {
    setAiError(null);
    const localSrc = topic.sources.find((s) => s.hasLocalFile);
    if (localSrc) {
      const blob = await getPdfBlob(localSrc.id);
      if (blob) {
        await runSummarizeOnBlob(blob, localSrc.name);
        return;
      }
    }
    const masterBlob = await getPdfBlob('master-guide');
    if (masterBlob && topic.sources.some((s) => s.usesMasterGuide)) {
      await runSummarizeOnBlob(masterBlob, topic.sources[0]?.name || 'Temario.pdf');
      return;
    }
    summarizePdfInputRef.current?.click();
  };

  const handlePickPdfAndSummarize = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const srcId = `src-${Date.now()}`;
    await savePdfBlob(srcId, file, file.name, topic.id);
    await runSummarizeOnBlob(file, file.name, srcId);
  };

  const handleSaveNewVersion = () => {
    const existing = topic.versions ?? [];
    const nextNum = existing.length + 1;
    const newVer: TopicVersion = {
      id: `ver-${Date.now()}`,
      label: `v${nextNum} · Versión personal`,
      createdAt: formatTimestamp(),
      intro: topic.intro,
      body: topic.body,
      conclusion: topic.conclusion,
    };
    onUpdateTopic(topic.id, {
      versions: [...existing, newVer],
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(`Versión "${newVer.label}" guardada correctamente.`);
  };

  const handleRestoreVersion = (version: TopicVersion) => {
    onUpdateTopic(topic.id, {
      intro: version.intro,
      body: version.body,
      conclusion: version.conclusion,
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(`Versión "${version.label}" cargada con éxito.`);
  };

  const baseFontSize = topic.editorFontSize ?? '14px';

  return (
    <>
      <section className="no-print space-y-3">
        {/* Barra Superior de Herramientas del Tema */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                onSaveNow();
                onBackToDashboard();
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-inkMuted hover:text-ink transition-colors shrink-0"
              aria-label="Volver al Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold bg-slateBlue text-white px-2 py-0.5 rounded whitespace-nowrap">
                  TEMA {topic.number}
                </span>
                <select
                  value={topic.id}
                  onChange={(e) => {
                    onSaveNow();
                    setAiFeedback(null);
                    setAiError(null);
                    onSelectTopic(e.target.value);
                  }}
                  aria-label="Cambiar tema activo"
                  className="text-sm font-bold text-ink bg-transparent border-b border-transparent hover:border-slate-300 focus:border-slateBlue focus:outline-none max-w-md truncate cursor-pointer"
                >
                  {allTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-inkMuted mt-0.5">
                Especialidad {specialtyObj.shortLabel}
              </p>
            </div>
          </div>

          {/* Botones de Acción (Estado, Guardar, IA y Descargas) */}
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <select
              value={topic.status}
              onChange={(e) => {
                onUpdateTopic(topic.id, {
                  status: e.target.value as TopicStatus,
                  lastModified: 'ahora',
                });
                onSaveNow();
              }}
              aria-label="Estado del tema"
              className={`px-2 py-1.5 rounded-lg border text-xs font-semibold focus:outline-none ${
                topic.status === 'ready'
                  ? 'bg-salviaLight text-salvia border-salvia/30'
                  : topic.status === 'drafting'
                    ? 'bg-amberLight text-amberAlert border-amber-300'
                    : 'bg-paperDark text-inkMuted border-slate-200'
              }`}
            >
              <option value="ready">Listo (100%)</option>
              <option value="drafting">Redactando</option>
              <option value="pending">Pendiente</option>
            </select>

            <button
              type="button"
              onClick={handleGlobalSave}
              className="px-2.5 py-1.5 rounded-lg bg-salvia text-white hover:bg-emerald-800 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              {globalSavedToast ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Tema guardado</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 shrink-0" />
                  <span>Guardar tema</span>
                </>
              )}
            </button>

            {/* Botón Feedback IA Navarra con globo explicativo al pasar el ratón */}
            <div className="relative group">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleRequestAiFeedback()}
                aria-describedby="tooltip-feedback-navarra"
                className="px-2.5 py-1.5 rounded-lg bg-slateBlueLight text-slateBlue border border-slateBlue/30 hover:bg-blue-100 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{aiLoading ? 'Analizando...' : 'Feedback IA Navarra'}</span>
              </button>

              <div
                id="tooltip-feedback-navarra"
                role="tooltip"
                className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 w-72 z-40 rounded-xl bg-ink text-white p-3 shadow-lg border border-slate-700 text-[11px] leading-relaxed"
              >
                <div className="hidden sm:block absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-ink rotate-45 border-l border-t border-slate-700" />
                <p className="font-bold text-white mb-1 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>Evaluador Experto · Tribunal Navarra</span>
                </p>
                <p className="text-slate-200">
                  Revisa tu borrador completo frente a la normativa foral (DF 67/2022, OF 64/2022 y DF 72/2021), destaca puntos fuertes y sugiere mejoras concretas para optimizar las 750 palabras del examen.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={mnemonicLoading}
              onClick={() => void handleSuggestMnemonic()}
              className="px-2.5 py-1.5 rounded-lg bg-paperDark text-ink border border-slate-200 hover:bg-slate-200 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-amberAlert shrink-0" />
              <span>{mnemonicLoading ? 'Creando...' : 'Sugerir Mnemotecnia'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPdfModal(topic.id, topic.sources[0]?.id ?? null)}
              title="Abrir enlace directo al PDF o marcador de este tema"
              className="px-2.5 py-1.5 rounded-lg bg-paper border border-slate-300 hover:border-slateBlue text-slateBlue font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>
                {topic.pdfStartPage
                  ? `PDF Pág. ${topic.pdfStartPage}`
                  : topic.sources[0]
                    ? `PDF (${topic.sources[0].pages})`
                    : 'Enlace PDF'}
              </span>
            </button>

            <div className="h-4 w-px bg-slate-300 mx-0.5 hidden sm:block" />

            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                <span>{docxExporting ? 'Generando...' : 'Exportar'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-inkMuted shrink-0" />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setShowPdfPreview(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2"
                  >
                    <FileDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>PDF (2 caras A4)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={docxExporting}
                    onClick={() => {
                      setExportMenuOpen(false);
                      void handleExportDocx();
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2 disabled:opacity-60"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Word (.docx)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Aviso de Descarga (se oculta a los 5 segundos) */}
        {downloadNotice && (
          <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{downloadNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadNotice(null)}
              className="p-0.5 rounded hover:bg-white/60"
              aria-label="Cerrar aviso de descarga"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Alerta de Error IA */}
        {aiError && (
          <div className="bg-amberLight border border-amberAlert/40 text-amber-900 rounded-xl p-3 text-xs flex items-start justify-between gap-3">
            <div>
              <strong className="font-bold">Aviso del Asistente IA:</strong> {aiError}
            </div>
            <button
              type="button"
              onClick={() => setAiError(null)}
              className="p-0.5 rounded hover:bg-amber-200/50"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Panel de Feedback IA Navarra */}
        {aiFeedback && (
          <div className="bg-white rounded-xl border border-slateBlue/30 p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-slateBlue" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slateBlue">
                  Evaluación Orientativa · Criterios Tribunal Navarra
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiFeedback(null)}
                className="text-xs text-inkMuted hover:text-ink"
              >
                Cerrar
              </button>
            </div>
            <p className="text-xs text-ink leading-relaxed font-medium">{aiFeedback.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
              <div className="bg-salviaLight/40 border border-salvia/20 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-salvia block">Puntos Fuertes</span>
                <ul className="space-y-1 text-ink list-disc pl-3.5">
                  {aiFeedback.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-slateBlueLight/60 border border-slateBlue/20 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-slateBlue block">Alineación Foral</span>
                <p className="text-ink leading-relaxed">{aiFeedback.navarraAlignment}</p>
              </div>
              <div className="bg-amberLight/50 border border-amberAlert/25 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-amber-800 block">Mejoras Prioritarias</span>
                <ul className="space-y-1 text-ink list-disc pl-3.5">
                  {aiFeedback.improvements.map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* VISTA DIVIDIDA (2 COLUMNAS RESPONSIVE MÁS ANCHA PARA TEXTOS) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* PANEL IZQUIERDO: Referencia (PDFs y Normativa Vinculada) */}
          {!expandedEditor && (
          <div className="lg:col-span-4 xl:col-span-3 space-y-3">
            {/* Normativa Foral Vinculada */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slateBlue flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Normativa Foral Vinculada</span>
                </span>
                <span className="text-[10px] font-mono text-salvia font-bold">
                  {visibleNormativa.length} Citas Listas
                </span>
              </div>

              {visibleNormativa.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-paper border border-slate-200 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">{item.code}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleInsertQuoteIntoConclusion(item.code)}
                          className="text-[10px] text-inkMuted hover:text-ink font-semibold"
                        >
                          + Citar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyQuote(item.id, item.quote)}
                          className="text-[10px] text-slateBlue font-semibold hover:underline flex items-center gap-0.5"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-salvia" />
                              <span className="text-salvia">Copiada</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar Cita</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-inkMuted italic leading-snug">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Documentos PDF de Apoyo y Fuentes */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted">
                    Fuentes & PDF Temario Oficial
                  </span>
                  <InfoButton guideKey="pdfOfficial" />
                </div>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.json"
                  onChange={(e) => void handleAddPdfSource(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="text-[10px] text-slateBlue font-semibold hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>Añadir archivo</span>
                </button>
              </div>

              <div className="space-y-1.5 text-xs">
                {topic.sources.length === 0 ? (
                  <div className="p-2.5 rounded-lg bg-paper border border-dashed border-slate-300 text-center space-y-1.5">
                    <p className="text-[11px] text-inkMuted italic">
                      Sin PDFs adjuntos todavía. Vincula un PDF o apunta a una página del temario.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenPdfModal(topic.id, null)}
                      className="text-[11px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1"
                    >
                      <Bookmark className="w-3 h-3" />
                      <span>Configurar enlace a página / marcador PDF</span>
                    </button>
                  </div>
                ) : (
                  topic.sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-paperDark border border-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenPdfModal(topic.id, src.id)}
                        className="truncate font-medium text-ink hover:text-slateBlue text-left flex items-center gap-1.5 min-w-0"
                        title="Abrir esta sección o marcador del PDF"
                      >
                        <ExternalLink className="w-3 h-3 text-slateBlue shrink-0" />
                        <span className="truncate">{src.name}</span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenPdfModal(topic.id, src.id)}
                          className="text-[10px] font-mono text-slateBlue bg-white border border-slateBlue/25 px-1.5 py-0.5 rounded hover:bg-slateBlueLight transition-colors whitespace-nowrap"
                        >
                          {src.bookmark ? `#${src.bookmark}` : src.pages}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deletePdfBlob(src.id);
                            onUpdateTopic(topic.id, {
                              sources: topic.sources.filter((s) => s.id !== src.id),
                            });
                            onSaveNow();
                          }}
                          className="text-inkMuted hover:text-red-600 p-0.5"
                          aria-label={`Quitar ${src.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <input
                ref={summarizePdfInputRef}
                type="file"
                accept=".pdf,.txt,.md,.json"
                onChange={(e) => void handlePickPdfAndSummarize(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={pdfSummarizing}
                onClick={() => void handleAutoSummarizeFromExistingOrUpload()}
                className="w-full py-2 px-3 rounded-lg bg-slateBlueLight/80 hover:bg-blue-100 border border-slateBlue/25 text-xs font-semibold text-slateBlue flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {pdfSummarizing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {pdfSummarizing
                    ? 'Procesando archivo según normativa...'
                    : 'Autocompletar Cajas 1–4 desde PDF/JSON'}
                </span>
              </button>

              <div className="text-[11px] bg-salviaLight/50 p-2.5 rounded-lg text-salvia font-medium flex items-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Tip Tribunal:</strong> {topic.tribunalTip}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSaveNow();
                  onGoToBlankSheet(topic.id);
                }}
                className="w-full py-2 px-3 rounded-lg bg-paperDark hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-ink transition-colors"
              >
                Practicar este tema en Folio en Blanco →
              </button>
            </div>
          </div>
          )}

          {/* PANEL DERECHO: Editor Estructurado en 4 Cajas */}
          <div className={`${expandedEditor ? 'lg:col-span-12' : 'lg:col-span-8 xl:col-span-9'} space-y-3`}>
            {/* Barra de Progreso de Palabras y Expansión de Anchura */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[240px]">
                <div className="flex justify-between text-xs mb-1 gap-2 flex-wrap">
                  <span className="font-bold text-ink">
                    Extensión Total:{' '}
                    <span className="font-mono tabular-nums text-salvia">
                      {totalWords} palabras
                    </span>
                  </span>
                  <span className="font-mono text-inkMuted text-[11px]">
                    Objetivo: 750 palabras (2 caras de examen a mano)
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`${extensionStatus.bar} h-full rounded-full transition-all duration-300`}
                    style={{ width: `${ratioPercent}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-bold px-2 py-1 rounded-md border font-mono tabular-nums whitespace-nowrap ${extensionStatus.cls}`}
                >
                  {extensionStatus.label}
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedEditor((v) => !v)}
                  title={expandedEditor ? 'Mostrar panel lateral de fuentes' : 'Ampliar ancho de la zona de texto'}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-paper hover:bg-paperDark text-[11px] font-semibold text-ink transition-colors whitespace-nowrap"
                >
                  {expandedEditor ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-slateBlue" />
                      <span>Mostrar panel</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-slateBlue" />
                      <span>Ampliar texto</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Historial y Pestañas de Acceso Rápido (Último guardado y últimos 2 escritos) */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <History className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                  <span>Control de Versiones y Cambios</span>
                  <InfoButton guideKey="versions" />
                </div>
                <button
                  type="button"
                  onClick={handleSaveNewVersion}
                  className="px-2.5 py-1 rounded-md bg-salvia text-white hover:bg-emerald-800 text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>Guardar versión</span>
                </button>
              </div>

              {(() => {
                const versions = topic.versions ?? [];
                const lastSaved = versions[versions.length - 1];
                const recentTwo = versions.slice(-2).reverse();

                return (
                  <div className="space-y-2 text-xs">
                    {lastSaved && (
                      <div className="flex items-center justify-between gap-2 bg-paperDark p-2 rounded-lg border border-slate-200">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleRestoreVersion(lastSaved)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleRestoreVersion(lastSaved);
                            }
                          }}
                          className="flex items-center gap-2 min-w-0 cursor-pointer group flex-1 text-left"
                          title="Hacer clic para cargar la última versión guardada"
                        >
                          <span className="font-bold text-salvia whitespace-nowrap text-[11px] uppercase">
                            Último guardado:
                          </span>
                          <span className="font-medium text-ink group-hover:text-slateBlue truncate">
                            {lastSaved.label} ({lastSaved.createdAt})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(lastSaved)}
                          className="px-2.5 py-1 rounded bg-slateBlue text-white hover:bg-blue-900 font-semibold text-[11px] shrink-0 cursor-pointer shadow-xs"
                        >
                          Cargar
                        </button>
                      </div>
                    )}

                    {recentTwo.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block">
                          Últimos 2 escritos / borradores recientes (haz clic para cargar):
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {recentTwo.map((ver) => {
                            const isCurrent =
                              ver.intro === topic.intro &&
                              ver.body === topic.body &&
                              ver.conclusion === topic.conclusion;
                            return (
                              <button
                                key={ver.id}
                                type="button"
                                onClick={() => handleRestoreVersion(ver)}
                                title={`Cargar versión (${ver.createdAt})`}
                                className={`px-3 py-1.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer shadow-xs ${
                                  isCurrent
                                    ? 'bg-slateBlue text-white border-slateBlue'
                                    : 'bg-white text-ink hover:bg-paperDark border-slate-300'
                                }`}
                              >
                                {ver.label} · {ver.createdAt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {versions.length === 0 && (
                      <p className="text-[11px] text-inkMuted">
                        Pulsa &ldquo;Guardar versión&rdquo; para registrar puntos de control de tu escritura.
                      </p>
                    )}
                  </div>
                );
              })()}

              {versionNotice && (
                <p className="text-[11px] text-salvia font-medium">{versionNotice}</p>
              )}
            </div>

            {/* Caja 1: Introducción Fija Reutilizable */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slateBlue uppercase tracking-wider">
                    Caja 1: Introducción Fija (Reutilizable en Bloque {topic.block})
                  </span>
                  <InfoButton guideKey="caja1" />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {introWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-intro-${topic.id}`}
                value={topic.intro}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { intro: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[125px]"
                accentColor="blue"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                placeholder="Redacta aquí la introducción común de tu bloque..."
              />
            </div>

            {/* Caja 2: Desarrollo Científico y Epígrafes */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-salvia uppercase tracking-wider">
                    Caja 2: Desarrollo y Núcleo Científico (Epígrafes Oficiales)
                  </span>
                  <InfoButton guideKey="caja2_3" />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {bodyWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-body-${topic.id}`}
                value={topic.body}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { body: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[320px]"
                accentColor="salvia"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                placeholder="Desarrolla los epígrafes científicos con títulos, negritas y listas..."
              />
            </div>

            {/* Caja 3: Conclusión Fija con Proyección Didáctica Foral */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slateBlue uppercase tracking-wider">
                    Caja 3: Conclusión Fija + Trasposición Didáctica en Navarra
                  </span>
                  <InfoButton guideKey="caja3" />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {conclusionWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-conclusion-${topic.id}`}
                value={topic.conclusion}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { conclusion: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[125px]"
                accentColor="blue"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                placeholder="Cierre con Situación de Aprendizaje y normativa foral de Navarra..."
              />
            </div>

            {/* Caja 4: Mnemotecnias y Esquemas de Pizarra */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amberAlert uppercase tracking-wider">
                    Caja 4: Reglas Mnemotécnicas y Esquema Mental de Emergencia
                  </span>
                  <InfoButton guideKey="caja4" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-amber-700 bg-amberLight px-1.5 py-0.5 rounded font-bold">
                    Para Retención Rápida
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddMnemonic((v) => !v)}
                    className="text-[11px] font-semibold text-slateBlue hover:underline flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Añadir regla</span>
                  </button>
                </div>
              </div>

              {showAddMnemonic && (
                <form
                  onSubmit={handleAddManualMnemonic}
                  className="p-2.5 rounded-lg bg-paper border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    placeholder="Título / Acrónimo (ej. G-C-I-M)"
                    value={newMnemonicTitle}
                    onChange={(e) => setNewMnemonicTitle(e.target.value)}
                    className="sm:col-span-4 text-xs bg-white border border-slate-300 rounded px-2 py-1.5"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Detalle de memorización..."
                    value={newMnemonicDetail}
                    onChange={(e) => setNewMnemonicDetail(e.target.value)}
                    className="sm:col-span-6 text-xs bg-white border border-slate-300 rounded px-2 py-1.5"
                    required
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 bg-slateBlue text-white text-xs font-semibold rounded px-3 py-1.5 hover:bg-blue-900"
                  >
                    Guardar
                  </button>
                </form>
              )}

              {topic.mnemonics.length === 0 ? (
                <p className="text-[11px] text-inkMuted italic">
                  Aún no hay reglas mnemotécnicas guardadas. Pulsa &ldquo;Sugerir Mnemotecnia&rdquo; o &ldquo;+ Añadir regla&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {topic.mnemonics.map((mn) => (
                    <div
                      key={mn.id}
                      className="p-2.5 rounded-lg bg-amberLight/30 border border-amberAlert/30 flex items-start justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-ink block">{mn.title}</span>
                        <p className="text-[11px] text-inkMuted mt-0.5 leading-snug">
                          {mn.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateTopic(topic.id, {
                            mnemonics: topic.mnemonics.filter((item) => item.id !== mn.id),
                          });
                          onSaveNow();
                        }}
                        className="text-inkMuted hover:text-red-600 p-0.5 shrink-0"
                        aria-label={`Eliminar mnemotecnia ${mn.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Modal Vista Previa Impresión PDF (2 Caras) */}
      {showPdfPreview ? (
        <TopicPrintPreviewModal
          topic={topic}
          specialty={specialty}
          onClose={() => setShowPdfPreview(false)}
        />
      ) : (
        <div className="hidden print-only-sheet font-serif text-sm leading-relaxed text-slate-900 space-y-4">
          <div className="border-b border-slate-300 pb-2 flex justify-between items-baseline">
            <strong className="font-sans text-sm">
              TEMA {topic.number}: {topic.title}
            </strong>
            <span className="font-sans text-xs text-slate-600">{specialtyObj.label}</span>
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
            <SafeRichTextView value={topic.body} />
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
      )}
    </>
  );
};
