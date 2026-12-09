import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Download,
  FileDown,
  FileText,
  Layers,
  LayoutGrid,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { SPECIALTIES } from '../data/initialData';
import type { TopicItem, TopicStatus, TribunalConfig } from '../types';
import { downloadTopicAsDocx } from '../utils/exporters';
import { calculateAtLeastOneProbability } from '../utils/probability';
import { getTopicSynergyInfo } from '../utils/synergyEngine';
import { getTopicBriefSummary, sortTopicsSelectedFirstNumeric } from '../utils/topicHelpers';
import { InfoButton } from './InfoButton';
import { TopicPrintPreviewModal } from './TopicPrintPreviewModal';

interface ScreenDashboardProps {
  topics: TopicItem[];
  tribunal: TribunalConfig;
  reviewSessionsCount: number;
  streakDays: number;
  onOpenTopic: (topicId: string) => void;
  onStartBlankSheet: (topicId: string) => void;
  onToggleTopicSelection: (topicId: string) => void;
  onToggleTopicStudied: (topicId: string) => void;
  onOptimizeBlock: (blockName: string) => void;
  onGoToDiagnostic?: () => void;
}

export const ScreenDashboard: React.FC<ScreenDashboardProps> = ({
  topics,
  tribunal,
  reviewSessionsCount,
  streakDays,
  onOpenTopic,
  onStartBlankSheet,
  onToggleTopicSelection,
  onToggleTopicStudied,
  onOptimizeBlock,
  onGoToDiagnostic,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [selectionScope, setSelectionScope] = useState<'selected' | 'all'>('all');
  const [viewMode, setViewMode] = useState<'blocks' | 'grid'>('grid');
  const [defaultCardsExpanded, setDefaultCardsExpanded] = useState(false);
  const [cardExpandOverrides, setCardExpandOverrides] = useState<Record<string, boolean>>({});

  const [blockNotice, setBlockNotice] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [openExportCardId, setOpenExportCardId] = useState<string | null>(null);
  const [exportingDocxId, setExportingDocxId] = useState<string | null>(null);
  const [previewTopicId, setPreviewTopicId] = useState<string | null>(null);
  const previewTopic = previewTopicId
    ? topics.find((t) => t.id === previewTopicId) ?? null
    : null;

  useEffect(() => {
    if (!blockNotice) return;
    const t = window.setTimeout(() => setBlockNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [blockNotice]);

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
    const matched = baseList.filter((topic) => {
      if (!topic) return false;
      const matchesStatus = statusFilter === 'all' || topic.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        String(topic.number ?? '').toLowerCase().includes(q) ||
        String(topic.title ?? '').toLowerCase().includes(q) ||
        String(topic.block ?? '').toLowerCase().includes(q)
      );
    });
    return sortTopicsSelectedFirstNumeric(matched);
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
    return Array.from(groups.entries()).map(([blockName, list]) => [
      blockName,
      sortTopicsSelectedFirstNumeric(list),
    ] as const);
  }, [filteredTopics]);

  const readyProgressPercent =
    tribunal.targetTopics > 0
      ? Math.min(100, Math.round((readyTopics.length / tribunal.targetTopics) * 100))
      : selectedTopics.length > 0
        ? Math.round((readyTopics.length / selectedTopics.length) * 100)
        : 0;

  const handleCardExportDocx = async (topic: TopicItem) => {
    setExportingDocxId(topic.id);
    try {
      await downloadTopicAsDocx(topic, specialtyObj.shortLabel);
      setDownloadNotice(`Tema ${topic.number} descargado en Word (.docx).`);
    } finally {
      setExportingDocxId(null);
    }
  };

  const isCardExpanded = (topicId: string) =>
    cardExpandOverrides[topicId] ?? defaultCardsExpanded;

  const allFilteredExpanded =
    filteredTopics.length > 0 && filteredTopics.every((t) => isCardExpanded(t.id));

  const handleToggleAllCards = () => {
    setDefaultCardsExpanded(!allFilteredExpanded);
    setCardExpandOverrides({});
    setOpenExportCardId(null);
  };

  const handleToggleSingleCard = (topicId: string) => {
    const nextOpen = !isCardExpanded(topicId);
    setCardExpandOverrides((prev) => ({ ...prev, [topicId]: nextOpen }));
    if (!nextOpen && openExportCardId === topicId) {
      setOpenExportCardId(null);
    }
  };

  const renderTopicCard = (topic: TopicItem) => {
    const isReady = topic.status === 'ready';
    const isDrafting = topic.status === 'drafting';
    const isExpanded = isCardExpanded(topic.id);
    const syn = isExpanded ? getTopicSynergyInfo(topic, topics) : undefined;
    const briefSummary = isExpanded ? getTopicBriefSummary(topic, syn) : '';

    const statusText = isReady
      ? 'Completado'
      : isDrafting
        ? 'En curso'
        : 'Pendiente';

    const statusTextColor = isReady
      ? 'text-salvia font-semibold'
      : isDrafting
        ? 'text-amberAlert font-semibold'
        : 'text-inkMuted';

    const isExportMenuOpen = openExportCardId === topic.id;

    return (
      <div
        key={topic.id}
        className={`rounded-lg transition-all bg-paper flex flex-col justify-between ${
          isExpanded ? 'p-2.5 sm:p-3' : 'p-2'
        } ${
          topic.selected
            ? 'border border-slateBlue/35 bg-white shadow-2xs'
            : 'border border-dashed border-slate-300 opacity-85'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <label
                className="inline-flex items-center cursor-pointer select-none shrink-0"
                title={
                  topic.selected
                    ? 'Tema incluido en Mi Selección (clic para desmarcar)'
                    : 'Incluir este tema en Mi Selección'
                }
              >
                <input
                  type="checkbox"
                  checked={topic.selected}
                  onChange={() => onToggleTopicSelection(topic.id)}
                  className="accent-slateBlue rounded w-3.5 h-3.5 cursor-pointer"
                  aria-label={`Seleccionar Tema ${topic.number}`}
                />
              </label>
              <span className="font-mono font-bold text-[11px] text-slateBlue tabular-nums whitespace-nowrap">
                Tema {topic.number}
              </span>
              <span className="text-slate-300 text-[10px]" aria-hidden="true">
                ·
              </span>
              <span className="text-[10px] font-mono text-inkMuted whitespace-nowrap">
                Tanda {topic.tanda}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className={`text-[10px] whitespace-nowrap ${statusTextColor}`}>
                {statusText}
              </span>
              <button
                type="button"
                onClick={() => onToggleTopicStudied(topic.id)}
                aria-pressed={isReady}
                aria-label={
                  isReady
                    ? `Desmarcar Tema ${topic.number} como estudiado`
                    : `Marcar Tema ${topic.number} como estudiado`
                }
                title={
                  isReady
                    ? 'Estudiado / Completado (clic para desmarcar)'
                    : 'Marcar como estudiado / completado (✓)'
                }
                className={`w-5 h-5 rounded border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isReady
                    ? 'bg-salvia text-white border-salvia hover:bg-emerald-800'
                    : 'bg-white text-slate-400 border-slate-200 hover:border-salvia/60 hover:text-salvia'
                }`}
              >
                <Check className="w-3 h-3 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleSingleCard(topic.id)}
                aria-expanded={isExpanded}
                title={isExpanded ? 'Recoger tarjeta' : 'Abrir detalle y descarga'}
                aria-label={isExpanded ? `Recoger Tema ${topic.number}` : `Abrir detalle del Tema ${topic.number}`}
                className="w-5 h-5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-inkMuted hover:text-ink flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenTopic(topic.id)}
            className="text-left w-full group mt-1 focus-visible:outline-2 focus-visible:outline-slateBlue rounded cursor-pointer"
          >
            <h3 className="text-[11.5px] font-bold text-ink group-hover:text-slateBlue transition-colors leading-snug line-clamp-2">
              {topic.title}
            </h3>
          </button>

          {isExpanded && (
            <p className="text-[11px] text-inkMuted mt-1 leading-snug line-clamp-2">
              {briefSummary}
            </p>
          )}
        </div>

        {isExpanded && (
          <div className="mt-2 pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] w-full">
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
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink bg-white hover:bg-paperDark px-2 py-1 rounded border border-slate-200 transition-colors whitespace-nowrap cursor-pointer"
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
                      setPreviewTopicId(topic.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-paper flex items-center gap-2 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>PDF completo</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenExportCardId(null);
                      void handleCardExportDocx(topic);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-paper flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Word (.docx)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenTopic(topic.id)}
              className="font-semibold text-slateBlue hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isReady ? 'Abrir editor' : 'Continuar'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <section className="no-print space-y-2.5">
        {/* Banner Discreto Prioritario: Reto de Folio en Blanco */}
        {priorityTopic && (
          <div className="bg-slateBlueLight/60 border border-slateBlue/25 text-ink rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amberAlert text-white uppercase tracking-wider shrink-0">
                Prioridad · Repaso {priorityTopic.nextReviewStage}
              </span>
              <span className="text-[11px] font-semibold text-ink truncate">
                Reto Folio en Blanco: &ldquo;Tema {priorityTopic.number} · {priorityTopic.title}&rdquo;
              </span>
              <span className="text-[10.5px] text-inkMuted whitespace-nowrap">
                (hace {priorityTopic.lastStudiedDaysAgo}d)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onStartBlankSheet(priorityTopic.id)}
              title="Comprueba cuánta estructura eres capaz de evocar sin mirar apuntes durante 30 minutos"
              className="h-7 whitespace-nowrap shrink-0 px-2.5 bg-amberAlert hover:bg-amber-600 text-white rounded-md text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>Reto 30 min</span>
            </button>
          </div>
        )}

        {/* 4 Tarjetas de Contadores Clave (compactas) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Temas Elegidos
              </span>
              <span className="text-[10px] text-salvia font-semibold block leading-tight">
                Meta: {tribunal.targetTopics}
              </span>
            </div>
            <div className="flex items-baseline gap-0.5 font-mono tabular-nums shrink-0">
              <span className="text-base font-black text-ink">{selectedTopics.length}</span>
              <span className="text-[10px] text-inkMuted">/{tribunal.totalTopics}</span>
            </div>
          </div>

          <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted truncate">
                Estudiados (✓)
              </span>
              <div className="flex items-baseline gap-0.5 font-mono tabular-nums shrink-0">
                <span className="text-base font-black text-salvia">{readyTopics.length}</span>
                <span className="text-[10px] text-inkMuted">/{tribunal.targetTopics}</span>
              </div>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1 mt-1 overflow-hidden">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${readyProgressPercent}%` }}
              />
            </div>
          </div>

          <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Prob. de Bola
              </span>
              <span className="text-[10px] text-inkMuted block leading-tight">
                Obj:{' '}
                <strong className="text-salvia font-mono tabular-nums">{targetProbability}%</strong>
              </span>
            </div>
            <span className="text-base font-black font-mono tabular-nums text-slateBlue shrink-0">
              {currentProbability}%
            </span>
          </div>

          <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Sesiones Repaso
              </span>
              <span className="text-[10px] text-inkMuted block leading-tight">
                Racha: {streakDays}d
              </span>
            </div>
            <span className="text-base font-black font-mono tabular-nums text-ink shrink-0">
              {reviewSessionsCount}
            </span>
          </div>
        </div>

        {/* Cuadrícula / Bloques de Carpetas por Tema */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                Temario y Progreso de Estudio
              </h2>
              <p className="text-[11px] text-inkMuted mt-0.5">
                Los temas seleccionados aparecen primero. Pulsa (✓) al completar un tema o despliega la tarjeta para descargar.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Botón global Recoger / Desplegar todos */}
              <button
                type="button"
                onClick={handleToggleAllCards}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-paper hover:bg-slate-100 text-[11px] font-semibold text-ink flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                title={allFilteredExpanded ? 'Recoger todos los temas para ampliar la visión' : 'Desplegar todos los temas'}
              >
                {allFilteredExpanded ? (
                  <>
                    <ChevronsDownUp className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>Recoger todos</span>
                  </>
                ) : (
                  <>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>Desplegar todos</span>
                  </>
                )}
              </button>

              {/* Selector de vista: Cuadrícula vs Bloques */}
              <div className="flex items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-slateBlue shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3 shrink-0" />
                  <span>Cuadrícula</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('blocks')}
                  className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'blocks'
                      ? 'bg-white text-slateBlue shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  <Layers className="w-3 h-3 shrink-0" />
                  <span>Por bloques</span>
                </button>
              </div>

              {/* Alcance: Elegidos vs Todos */}
              <div className="flex items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectionScope('selected')}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
                  className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
            <div className="flex flex-wrap items-center gap-1 bg-paperDark p-1 rounded-lg border border-slate-200/70 text-[11px] w-full sm:w-auto">
              {(
                [
                  { id: 'all', label: 'Todos los estados' },
                  { id: 'pending', label: 'Pendiente' },
                  { id: 'drafting', label: 'En curso' },
                  { id: 'ready', label: 'Completado' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-ink shadow-xs'
                      : 'text-inkMuted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-inkMuted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por número, bloque o título..."
                className="text-xs bg-paper border border-slate-200 rounded-md pl-7 pr-2.5 py-1.5 focus:outline-none focus:border-slateBlue w-full sm:w-60"
              />
            </div>
          </div>

          {blockNotice && (
            <div className="bg-salviaLight/70 border border-salvia/30 text-salvia rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
              <span>{blockNotice}</span>
              <button
                type="button"
                onClick={() => setBlockNotice(null)}
                className="p-0.5 rounded hover:bg-white/60 cursor-pointer"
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
                className="p-0.5 rounded hover:bg-white/60 cursor-pointer"
                aria-label="Cerrar aviso de descarga"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {topics.length === 0 ? (
            <div className="p-8 text-center bg-paper rounded-xl border border-dashed border-slate-300 space-y-2">
              <p className="text-xs font-semibold text-ink">
                Todavía no hay temas cargados en tu temario.
              </p>
              <p className="text-[11px] text-inkMuted">
                Sube tu archivo JSON en 1. Diagnóstico para cargar todos los temas y ver tu progreso.
              </p>
              {onGoToDiagnostic && (
                <button
                  type="button"
                  onClick={onGoToDiagnostic}
                  className="px-3 py-1.5 rounded-md bg-slateBlue hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Ir a 1. Diagnóstico
                </button>
              )}
            </div>
          ) : filteredTopics.length === 0 ? (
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
                className="text-xs font-semibold text-slateBlue hover:underline cursor-pointer"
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
                        <span className="text-xs font-bold text-slateBlue">
                          {blockName}
                        </span>
                        <span className="text-slate-300 text-xs" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[11px] font-mono text-inkMuted tabular-nums">
                          {blockTopics.length} {blockTopics.length === 1 ? 'tema' : 'temas'} ·{' '}
                          {blockReadyCount} {blockReadyCount === 1 ? 'completado' : 'completados'}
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                      {blockTopics.map(renderTopicCard)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {filteredTopics.map(renderTopicCard)}
            </div>
          )}
        </div>
      </section>

      {previewTopic && (
        <TopicPrintPreviewModal
          topic={previewTopic}
          specialty={tribunal.specialty}
          onClose={() => setPreviewTopicId(null)}
        />
      )}
    </>
  );
};
