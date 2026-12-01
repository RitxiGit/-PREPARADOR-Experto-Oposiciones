import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  Clock,
  Cloud,
  Download,
  FileDown,
  FileText,
  FileUp,
  Layers,
  LayoutGrid,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { SPECIALTIES } from '../data/initialData';
import type { NormativaItem, TopicItem, TopicStatus, TribunalConfig } from '../types';
import { downloadTopicAsDocx } from '../utils/exporters';
import { savePdfBlob } from '../utils/pdfStorage';
import { summarizePdfIntoTopicBoxes } from '../utils/pdfSummarize';
import { calculateAtLeastOneProbability, countWords } from '../utils/probability';
import { parseTopicsJsonFile } from '../utils/syllabusParser';
import { GoogleDriveModal } from './GoogleDriveModal';
import { TopicPrintPreviewModal } from './TopicPrintPreviewModal';
import { InfoButton } from './InfoButton';

interface ScreenDashboardProps {
  topics: TopicItem[];
  tribunal: TribunalConfig;
  normativa: NormativaItem[];
  reviewSessionsCount: number;
  streakDays: number;
  onOpenTopic: (topicId: string) => void;
  onStartBlankSheet: (topicId: string) => void;
  onOpenPdfModal: (topicId: string, sourceId?: string | null) => void;
  onUpsertTopicsFromPdf: (importedTopics: TopicItem[]) => void;
  onToggleTopicSelection: (topicId: string) => void;
  onOptimizeBlock: (blockName: string) => void;
}

export const ScreenDashboard: React.FC<ScreenDashboardProps> = ({
  topics,
  tribunal,
  normativa,
  reviewSessionsCount,
  streakDays,
  onOpenTopic,
  onStartBlankSheet,
  onOpenPdfModal,
  onUpsertTopicsFromPdf,
  onToggleTopicSelection,
  onOptimizeBlock,
}) => {
  const multiPdfInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [selectionScope, setSelectionScope] = useState<'selected' | 'all'>('selected');
  const [viewMode, setViewMode] = useState<'blocks' | 'grid'>('blocks');

  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [blockNotice, setBlockNotice] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [showDriveModal, setShowDriveModal] = useState(false);

  const [openExportCardId, setOpenExportCardId] = useState<string | null>(null);
  const [exportingDocxId, setExportingDocxId] = useState<string | null>(null);
  const [previewTopic, setPreviewTopic] = useState<TopicItem | null>(null);

  useEffect(() => {
    if (!importSuccess) return;
    const t = window.setTimeout(() => setImportSuccess(null), 5000);
    return () => window.clearTimeout(t);
  }, [importSuccess]);

  useEffect(() => {
    if (!blockNotice) return;
    const t = window.setTimeout(() => setBlockNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [blockNotice]);

  useEffect(() => {
    if (!importError) return;
    const t = window.setTimeout(() => setImportError(null), 5000);
    return () => window.clearTimeout(t);
  }, [importError]);

  useEffect(() => {
    if (!downloadNotice) return;
    const t = window.setTimeout(() => setDownloadNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [downloadNotice]);

  useEffect(() => {
    if (!openExportCardId) return;
    const handleClickOutside = () => setOpenExportCardId(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenExportCardId(null);
    };
    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openExportCardId]);

  const specialtyObj = SPECIALTIES.find((s) => s.id === tribunal.specialty) ?? SPECIALTIES[0];

  const selectedTopics = useMemo(() => topics.filter((t) => t.selected), [topics]);
  const readyTopics = useMemo(
    () => selectedTopics.filter((t) => t.status === 'ready'),
    [selectedTopics]
  );

  const currentProbability = calculateAtLeastOneProbability(
    tribunal.totalTopics,
    readyTopics.length,
    tribunal.ballsDrawn
  );
  const targetProbability = calculateAtLeastOneProbability(
    tribunal.totalTopics,
    tribunal.targetTopics,
    tribunal.ballsDrawn
  );

  const priorityTopic = useMemo(() => {
    return (
      selectedTopics.find((t) => t.id === 'tema-04') ??
      selectedTopics.find((t) => t.nextReviewStage === 'R3') ??
      selectedTopics[0]
    );
  }, [selectedTopics]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseList = selectionScope === 'selected' ? selectedTopics : topics;
    return baseList.filter((topic) => {
      const matchesStatus = statusFilter === 'all' || topic.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        topic.number.toLowerCase().includes(q) ||
        topic.title.toLowerCase().includes(q) ||
        topic.block.toLowerCase().includes(q)
      );
    });
  }, [selectionScope, selectedTopics, topics, searchQuery, statusFilter]);

  const groupedBlocks = useMemo(() => {
    const groups = new Map<string, TopicItem[]>();
    for (const topic of filteredTopics) {
      const blockName = topic.block?.trim() || 'Bloque General';
      const list = groups.get(blockName);
      if (list) {
        list.push(topic);
      } else {
        groups.set(blockName, [topic]);
      }
    }
    return Array.from(groups.entries());
  }, [filteredTopics]);

  const readyProgressPercent =
    selectedTopics.length > 0
      ? Math.round((readyTopics.length / selectedTopics.length) * 100)
      : 0;

  const handleDriveImportBlob = async (file: Blob, fileName: string) => {
    const specialtyLabel = specialtyObj.label;
    const verifiedCodes = normativa.filter((n) => n.verified).map((n) => n.code);
    const normativaCodes =
      verifiedCodes.length > 0 ? verifiedCodes : normativa.slice(0, 3).map((n) => n.code);
    const existingBlocks = Array.from(new Set(topics.map((t) => t.block).filter(Boolean)));

    setImportError(null);
    setImportSuccess(null);

    const matchNum = fileName.match(/\b(\d{1,2})\b/);
    const fallbackNumber = matchNum ? matchNum[1].padStart(2, '0') : String(topics.length + 1).padStart(2, '0');

    const summary = await summarizePdfIntoTopicBoxes({
      file,
      fileName,
      specialty: specialtyLabel,
      normativaList: normativaCodes,
      fallbackNumber,
      existingBlocks,
    });

    const paddedNumber = (summary.topicNumber || fallbackNumber)
      .replace(/\D/g, '')
      .slice(0, 2)
      .padStart(2, '0');

    const sourceId = `src-drive-${Date.now()}`;
    await savePdfBlob(sourceId, file);

    const nowLabel = new Date().toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const totalSummaryWords = countWords(
      `${summary.intro}\n${summary.body}\n${summary.conclusion}`
    );

    const importedItem: TopicItem = {
      id: `tema-drive-${paddedNumber}-${Date.now()}`,
      number: paddedNumber,
      title: summary.topicTitle || fileName.replace(/\.(pdf|txt)$/i, ''),
      block: summary.block || 'Temario Importado Drive',
      status: totalSummaryWords >= 550 ? 'ready' : 'drafting',
      synergyWith: null,
      synergyLabel: 'Google Drive · Resumen IA',
      isNavarraSpecific: false,
      tanda: 1,
      selected: true,
      normativaCode: summary.normativaCode || normativaCodes[0] || 'DF 67/2022',
      aulaApplication: summary.aulaApplication || 'Situación de Aprendizaje en Navarra.',
      tribunalTip:
        summary.tribunalTip ||
        'Relaciona los saberes básicos con el Decreto Foral 67/2022 y medidas DUA.',
      intro: summary.intro,
      body: summary.body,
      conclusion: summary.conclusion,
      pdfStartPage: 1,
      versions: [
        {
          id: `ver-drive-${Date.now()}`,
          label: 'v1 · Resumen IA Normativa',
          createdAt: nowLabel,
          intro: summary.intro,
          body: summary.body,
          conclusion: summary.conclusion,
        },
      ],
      mnemonics: (summary.mnemonics ?? []).map((mn, idx) => ({
        id: `mn-drive-${Date.now()}-${idx}`,
        title: mn.title,
        detail: mn.detail,
      })),
      sources: [
        {
          id: sourceId,
          name: fileName,
          pages: 'Pág 1',
          startPage: 1,
          hasLocalFile: true,
        },
      ],
      lastModified: 'ahora',
      lastStudiedDaysAgo: 0,
      nextReviewStage: 'R1',
    };

    onUpsertTopicsFromPdf([importedItem]);
    setViewMode('blocks');
    setImportSuccess(`Tema "${importedItem.title}" importado desde Google Drive y resumido en Cajas 1–4.`);
  };

  const handleImportTopicPdfs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    e.target.value = '';

    const verifiedCodes = normativa.filter((n) => n.verified).map((n) => n.code);
    const normativaCodes =
      verifiedCodes.length > 0 ? verifiedCodes : normativa.slice(0, 3).map((n) => n.code);
    const existingBlocks = Array.from(new Set(topics.map((t) => t.block).filter(Boolean)));

    setImportError(null);
    setImportSuccess(null);

    const imported: TopicItem[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setImportProgress(`Analizando y agrupando (${i + 1}/${files.length}): ${file.name}...`);

        const isJson =
          file.type === 'application/json' || file.name.toLowerCase().endsWith('.json');
        if (isJson) {
          const jsonText = await file.text();
          const parsedFromJson = parseTopicsJsonFile(
            jsonText,
            file.name,
            normativaCodes[0] || 'DF 67/2022'
          );
          if (parsedFromJson && parsedFromJson.length > 0) {
            const jsonBlobId = `src-json-${Date.now()}-${i}`;
            await savePdfBlob(jsonBlobId, file, file.name, parsedFromJson[0].id);
            imported.push(...parsedFromJson);
            continue;
          }
        }

        const matchNum = file.name.match(/\b(\d{1,2})\b/);
        const fallbackNumber = matchNum
          ? matchNum[1].padStart(2, '0')
          : String(topics.length + i + 1).padStart(2, '0');

        const summary = await summarizePdfIntoTopicBoxes({
          file,
          fileName: file.name,
          specialty: specialtyObj.label,
          normativaList: normativaCodes,
          fallbackNumber,
          existingBlocks,
        });

        const paddedNumber = (summary.topicNumber || fallbackNumber)
          .replace(/\D/g, '')
          .slice(0, 2)
          .padStart(2, '0');

        const sourceId = `src-pdf-${Date.now()}-${i}`;
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          await savePdfBlob(sourceId, file);
        }

        const nowLabel = new Date().toLocaleString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });

        const totalSummaryWords = countWords(
          `${summary.intro}\n${summary.body}\n${summary.conclusion}`
        );

        imported.push({
          id: `tema-pdf-${paddedNumber}-${Date.now()}-${i}`,
          number: paddedNumber,
          title: summary.topicTitle || file.name.replace(/\.(pdf|txt)$/i, ''),
          block: summary.block || 'Temario Importado',
          status: totalSummaryWords >= 550 ? 'ready' : 'drafting',
          synergyWith: null,
          synergyLabel: 'Sinergia de Bloque',
          isNavarraSpecific: false,
          tanda: 1,
          selected: true,
          normativaCode: summary.normativaCode || normativaCodes[0] || 'DF 67/2022',
          aulaApplication: summary.aulaApplication || 'Situación de Aprendizaje en Navarra.',
          tribunalTip:
            summary.tribunalTip ||
            'Relaciona los saberes básicos con el Decreto Foral 67/2022 y medidas DUA.',
          intro: summary.intro,
          body: summary.body,
          conclusion: summary.conclusion,
          pdfStartPage: 1,
          versions: [
            {
              id: `ver-ai-${Date.now()}-${i}`,
              label: 'v1 · Resumen IA Normativa',
              createdAt: nowLabel,
              intro: summary.intro,
              body: summary.body,
              conclusion: summary.conclusion,
            },
          ],
          mnemonics: (summary.mnemonics ?? []).map((mn, idx) => ({
            id: `mn-pdf-${Date.now()}-${i}-${idx}`,
            title: mn.title,
            detail: mn.detail,
          })),
          sources: isPdf
            ? [
                {
                  id: sourceId,
                  name: file.name,
                  pages: 'Pág 1',
                  startPage: 1,
                  hasLocalFile: true,
                },
              ]
            : [],
          lastModified: 'ahora',
          lastStudiedDaysAgo: 0,
          nextReviewStage: 'R1',
        });
      }

      if (imported.length > 0) {
        onUpsertTopicsFromPdf(imported);
        setViewMode('blocks');
        setImportSuccess(
          `${imported.length} ${imported.length === 1 ? 'tema resumido' : 'temas resumidos'} y agrupados por bloques normativos. Puedes seleccionarlos, imprimirlos o abrir su editor.`
        );
      }
    } catch (err: unknown) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el resumen automático desde el PDF.'
      );
    } finally {
      setImportProgress(null);
    }
  };

  const handleCardExportDocx = async (topic: TopicItem) => {
    setExportingDocxId(topic.id);
    try {
      await downloadTopicAsDocx(topic, specialtyObj.shortLabel);
      setDownloadNotice(`Tema ${topic.number} descargado en Word (.docx).`);
    } finally {
      setExportingDocxId(null);
    }
  };

  const renderTopicCard = (topic: TopicItem) => {
    const totalWords = countWords(`${topic.intro}\n${topic.body}\n${topic.conclusion}`);
    const isReady = topic.status === 'ready';
    const isDrafting = topic.status === 'drafting';

    const badgeStyle = isReady
      ? 'bg-salviaLight text-salvia border-salvia/30'
      : isDrafting
        ? 'bg-amberLight text-amberAlert border-amber-300'
        : 'bg-slate-100 text-inkMuted border-slate-200';

    const statusText = isReady
      ? 'Listo (100%)'
      : isDrafting
        ? `Redactando (${Math.min(90, Math.max(25, Math.round((totalWords / 750) * 100)))}%)`
        : 'Pendiente';

    const numBoxStyle = isReady
      ? 'bg-slateBlueLight text-slateBlue'
      : isDrafting
        ? 'bg-amberLight text-amberAlert'
        : 'bg-slate-200/70 text-inkMuted';

    const primaryPdf = topic.sources[0];
    const pdfLinkLabel = topic.pdfStartPage
      ? `PDF pág. ${topic.pdfStartPage}`
      : primaryPdf
        ? `PDF · ${primaryPdf.pages}`
        : 'PDF';

    const isExportMenuOpen = openExportCardId === topic.id;

    return (
      <div
        key={topic.id}
        className={`rounded-xl p-3.5 transition-all bg-paper flex flex-col justify-between ${
          !topic.selected
            ? 'border border-dashed border-slate-300 opacity-80'
            : topic.id === 'tema-04'
              ? 'border-2 border-slateBlue/40 shadow-xs'
              : 'border border-slate-200 shadow-xs'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label
                className="inline-flex items-center gap-1 cursor-pointer select-none"
                title="Seleccionar este tema para incluirlo en tu temario de estudio"
              >
                <input
                  type="checkbox"
                  checked={topic.selected}
                  onChange={() => onToggleTopicSelection(topic.id)}
                  className="accent-slateBlue rounded w-3.5 h-3.5 cursor-pointer"
                  aria-label={`Seleccionar Tema ${topic.number}`}
                />
              </label>
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${numBoxStyle}`}
              >
                {topic.number}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${badgeStyle}`}
            >
              {statusText}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenTopic(topic.id)}
            className="text-left w-full group mt-2.5 focus-visible:outline-2 focus-visible:outline-slateBlue rounded"
          >
            <h3 className="text-xs font-bold text-ink group-hover:text-slateBlue transition-colors leading-snug">
              {topic.title}
            </h3>
          </button>
          <p className="text-[11px] text-inkMuted mt-1 leading-snug">
            {totalWords} palabras · {topic.mnemonics.length} esquemas · {topic.block}
          </p>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between gap-1.5 text-[11px] w-full">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenPdfModal(topic.id, primaryPdf?.id ?? null)}
              title="Abrir sección o marcador del PDF de este tema"
              className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-slateBlue bg-slateBlueLight/70 hover:bg-slateBlueLight px-1.5 py-0.5 rounded border border-slateBlue/20 transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-3 h-3 shrink-0" />
              <span>{pdfLinkLabel}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenExportCardId((curr) => (curr === topic.id ? null : topic.id));
                }}
                aria-expanded={isExportMenuOpen}
                aria-haspopup="menu"
                title="Descargar en PDF o Word"
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink bg-white hover:bg-paperDark px-1.5 py-0.5 rounded border border-slate-300 transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-slateBlue shrink-0" />
                <span>{exportingDocxId === topic.id ? '...' : 'Descargar'}</span>
                <ChevronDown className="w-2.5 h-2.5 text-inkMuted shrink-0" />
              </button>

              {isExportMenuOpen && (
                <div
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-0 bottom-full mb-1.5 w-40 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenExportCardId(null);
                      setPreviewTopic(topic);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-paper flex items-center gap-2"
                  >
                    <FileDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>PDF (2 caras)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenExportCardId(null);
                      void handleCardExportDocx(topic);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-paper flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Word (.docx)</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenTopic(topic.id)}
            className="font-semibold text-slateBlue hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>{isReady ? 'Abrir editor' : 'Continuar'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <section className="no-print space-y-4">
        {/* Banner Prioritario: Reto de Folio en Blanco */}
        {priorityTopic && (
          <div className="bg-gradient-to-r from-slateBlue to-blue-950 text-white rounded-xl p-4 sm:p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amberAlert text-white uppercase tracking-wider">
                    Prioridad Hoy · Repaso {priorityTopic.nextReviewStage}
                  </span>
                  <span className="text-xs text-slate-300">
                    Hace {priorityTopic.lastStudiedDaysAgo} días del último estudio
                  </span>
                </div>
                <h1 className="text-base font-bold tracking-tight">
                  Reto Activo: Folio en Blanco sobre &ldquo;Tema {priorityTopic.number} -{' '}
                  {priorityTopic.title}&rdquo;
                </h1>
                <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                  Comprueba cuánta estructura eres capaz de evocar sin mirar apuntes durante 30 minutos. Métrica clave de consolidación.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartBlankSheet(priorityTopic.id)}
                className="whitespace-nowrap shrink-0 px-4 py-2.5 bg-amberAlert hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>Iniciar Reto Cronometrado</span>
              </button>
            </div>
          </div>
        )}

        {/* 4 Tarjetas de Contadores Clave */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted block mb-1">
              Temas Elegidos
            </span>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-black text-ink">{selectedTopics.length}</span>
              <span className="text-xs text-inkMuted">/ {tribunal.totalTopics}</span>
            </div>
            <p className="text-[11px] text-salvia font-semibold mt-1">
              Meta fijada: {tribunal.targetTopics} temas
            </p>
          </div>

          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted block mb-1">
              Temas Listos (Redactados)
            </span>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-black text-salvia">{readyTopics.length}</span>
              <span className="text-xs text-inkMuted">/ {selectedTopics.length}</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${readyProgressPercent}%` }}
              />
            </div>
          </div>

          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted block mb-1">
              Probabilidad de Bola
            </span>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-black text-slateBlue">{currentProbability}%</span>
              <span className="text-[10px] text-inkMuted">actual</span>
            </div>
            <p className="text-[11px] text-inkMuted mt-1">
              Objetivo final:{' '}
              <strong className="text-salvia font-mono tabular-nums">{targetProbability}%</strong>
            </p>
          </div>

          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted block mb-1">
              Sesiones Repaso
            </span>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-black text-ink">{reviewSessionsCount}</span>
              <span className="text-xs text-salvia font-semibold font-sans">↑ 4 esta semana</span>
            </div>
            <p className="text-[11px] text-inkMuted mt-1">Racha: {streakDays} días seguidos</p>
          </div>
        </div>

        {/* Cuadrícula / Bloques de Carpetas por Tema */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                Carpetas por Bloques y Selección de Temas
              </h2>
              <p className="text-[11px] text-inkMuted mt-0.5">
                Marca el check para elegir qué temas usar en tu plan, descarga desde el desplegable o pulsa &ldquo;Abrir editor&rdquo;.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={multiPdfInputRef}
                type="file"
                accept=".pdf,.txt,.md,.json"
                multiple
                onChange={(e) => void handleImportTopicPdfs(e)}
                className="hidden"
              />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={Boolean(importProgress)}
                  onClick={() => multiPdfInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-slateBlue hover:bg-blue-900 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {importProgress ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {importProgress ? 'Procesando archivos...' : 'Subir PDFs / JSON de Temas'}
                  </span>
                </button>
                <InfoButton guideKey="pdfOfficial" />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowDriveModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
                  title="Importar PDFs directamente desde tu cuenta de Google Drive"
                >
                  <Cloud className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                  <span>Google Drive</span>
                </button>
                <InfoButton guideKey="googleDrive" />
              </div>

              {/* Selector de vista: Bloques vs Cuadrícula */}
              <div className="flex items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewMode('blocks')}
                  className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                    viewMode === 'blocks'
                      ? 'bg-white text-slateBlue shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  <Layers className="w-3 h-3 shrink-0" />
                  <span>Por bloques</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                    viewMode === 'grid'
                      ? 'bg-white text-slateBlue shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3 shrink-0" />
                  <span>Cuadrícula</span>
                </button>
              </div>

              {/* Alcance: Elegidos vs Todos */}
              <div className="flex items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectionScope('selected')}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    selectionScope === 'selected'
                      ? 'bg-white text-ink shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  Elegidos ({selectedTopics.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionScope('all')}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    selectionScope === 'all'
                      ? 'bg-white text-ink shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  Todos ({topics.length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px]">
              {(
                [
                  { id: 'all', label: 'Todos los estados' },
                  { id: 'ready', label: 'Listos' },
                  { id: 'drafting', label: 'Redactando' },
                  { id: 'pending', label: 'Pendientes' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-ink shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-inkMuted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por número, bloque o palabra..."
                className="text-xs bg-paper border border-slate-200 rounded-md pl-7 pr-2.5 py-1.5 focus:outline-none focus:border-slateBlue w-60"
              />
            </div>
          </div>

          {importProgress && (
            <div className="bg-slateBlueLight/60 border border-slateBlue/25 text-slateBlue rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{importProgress}</span>
            </div>
          )}

          {importSuccess && (
            <div className="bg-salviaLight/70 border border-salvia/30 text-salvia rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
              <span>{importSuccess}</span>
              <button
                type="button"
                onClick={() => setImportSuccess(null)}
                className="p-0.5 rounded hover:bg-white/60"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {blockNotice && (
            <div className="bg-salviaLight/70 border border-salvia/30 text-salvia rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
              <span>{blockNotice}</span>
              <button
                type="button"
                onClick={() => setBlockNotice(null)}
                className="p-0.5 rounded hover:bg-white/60"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {downloadNotice && (
            <div className="bg-salviaLight/70 border border-salvia/30 text-salvia rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
              <span>{downloadNotice}</span>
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

          {importError && (
            <div className="bg-amberLight border border-amberAlert/40 text-amber-900 rounded-lg px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
              <span>
                <strong>No se pudo resumir el PDF:</strong> {importError}
              </span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="p-0.5 rounded hover:bg-amber-200/50"
                aria-label="Cerrar aviso de error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {filteredTopics.length === 0 ? (
            <div className="p-8 text-center bg-paper rounded-xl border border-dashed border-slate-300 space-y-2">
              <p className="text-xs font-semibold text-ink">
                No hay temas que coincidan con tu filtro actual.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setSelectionScope('all');
                }}
                className="text-xs font-semibold text-slateBlue hover:underline"
              >
                Mostrar todos los temas disponibles
              </button>
            </div>
          ) : viewMode === 'blocks' ? (
            <div className="space-y-4">
              {groupedBlocks.map(([blockName, blockTopics]) => {
                const blockReadyCount = blockTopics.filter((t) => t.status === 'ready').length;
                return (
                  <div
                    key={blockName}
                    className="rounded-xl border border-slate-200/90 bg-paper/50 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-slateBlueLight text-slateBlue text-[11px] font-bold">
                          {blockName}
                        </span>
                        <span className="text-[11px] font-mono text-inkMuted tabular-nums">
                          {blockTopics.length} {blockTopics.length === 1 ? 'tema' : 'temas'} ·{' '}
                          {blockReadyCount} {blockReadyCount === 1 ? 'listo' : 'listos'}
                        </span>
                      </div>

                      {blockTopics.length >= 2 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onOptimizeBlock(blockName);
                              setBlockNotice(
                                `Bloque "${blockName}" optimizado: se ha unificado la Introducción (Caja 1) y Conclusión Foral (Caja 3) del tema de referencia en todos los temas del bloque (conservando los borradores previos en Versiones).`
                              );
                            }}
                            title="Comparte la Introducción y Conclusión Foral del tema más completo con el resto del bloque para ahorrar tiempo de estudio"
                            className="px-2.5 py-1 rounded-md bg-white hover:bg-salviaLight/60 border border-slate-200 hover:border-salvia/40 text-[11px] font-semibold text-salvia flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>Optimizar bloque (compartir Intro/Cierre)</span>
                          </button>
                          <InfoButton guideKey="optimizeBlock" />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {blockTopics.map(renderTopicCard)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTopics.map(renderTopicCard)}
            </div>
          )}
        </div>
      </section>

      {previewTopic && (
        <TopicPrintPreviewModal
          topic={previewTopic}
          specialty={tribunal.specialty}
          onClose={() => setPreviewTopic(null)}
        />
      )}

      {showDriveModal && (
        <GoogleDriveModal
          onImportBlob={handleDriveImportBlob}
          onClose={() => setShowDriveModal(false)}
        />
      )}
    </>
  );
};
