import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  Filter,
  GitBranch,
  LayoutGrid,
  Link2,
  List,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  X,
} from 'lucide-react';
import type { NormativaItem, TopicItem, TopicStatus, TribunalConfig } from '../types';
import { calculateAtLeastOneProbability, computeStudyPacePlan } from '../utils/probability';
import { stripHtmlToPlainText } from '../utils/richText';
import {
  buildRecommendedSynergySelection,
  classifyTopicMacroBlock4,
  getTopicSynergyInfo,
  SYNERGY_CLUSTERS,
  type MacroBlock4,
} from '../utils/synergyEngine';
import { getTopicBriefSummary, sortTopicsSelectedFirstNumeric } from '../utils/topicHelpers';
import { NormativaViewerModal } from './NormativaViewerModal';

interface ScreenPlannerProps {
  topics: TopicItem[];
  targetTopics: number;
  tribunal?: TribunalConfig;
  normativa?: NormativaItem[];
  completedMilestones: Record<string, boolean>;
  onToggleTopicSelection: (topicId: string) => void;
  onBatchSetTopicsSelected?: (topicIds: string[], selected: boolean) => void;
  onToggleTopicStudied: (topicId: string) => void;
  onChangeTopicTanda: (topicId: string, tanda: 1 | 2 | 3 | 4) => void;
  onUpdateAulaApplication: (topicId: string, value: string) => void;
  onToggleMilestone: (key: string) => void;
  onOpenTopicWorkspace: (topicId: string) => void;
  onBackToDiagnostic: () => void;
  onGoToDashboard: () => void;
  onApplySynergySelection?: () => void;
}

type MacroArea = 'Geografía' | 'Historia' | 'Historia del Arte';

function normalizeSearchText(value?: string | null): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function classifyMacroArea(topic: TopicItem): MacroArea {
  const blockLower = (topic.block || '').toLowerCase();
  const titleLower = (topic.title || '').toLowerCase();

  if (blockLower.includes('arte')) {
    return 'Historia del Arte';
  }
  if (blockLower.includes('geografía') || blockLower.includes('geografia')) {
    return 'Geografía';
  }
  if (blockLower.includes('historia') || blockLower.includes('mundo actual')) {
    return 'Historia';
  }

  if (
    /\barte\b|románico|gótico|neoclasicismo|romanticismo|realismo|impresionismo|postimpresionismo|vanguardias artísticas/.test(
      titleLower
    )
  ) {
    return 'Historia del Arte';
  }
  if (
    /relieve|clima|hidrografía|biogeográf|tierra en el universo|cartográf|bioclimátic|espacio rural|pesquera|industria|terciari|urbanizaci|organización territorial|desequilibrios territoriales|unión europea|medioambient|población|migratori/.test(
      titleLower
    )
  ) {
    return 'Geografía';
  }
  return 'Historia';
}

function getNormativaLinkageForArea(area: MacroArea): {
  areaCls: string;
  df67Detail: string;
  of64Detail: string;
  df72Detail: string;
} {
  if (area === 'Geografía') {
    return {
      areaCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      df67Detail: 'Saberes de Territorio, Paisaje y Sostenibilidad en Navarra',
      of64Detail: 'Evaluación competencial de proyectos cartográficos y GIS',
      df72Detail: 'DUA y accesibilidad espacial en salidas y análisis territorial',
    };
  }
  if (area === 'Historia del Arte') {
    return {
      areaCls: 'bg-amber-50 text-amber-900 border-amber-200',
      df67Detail: 'Conciencia y Expresiones Culturales · Patrimonio artístico foral',
      of64Detail: 'Evaluación formativa de comentario de obra y patrimonio',
      df72Detail: 'DUA multisensorial en lectura de patrimonio y museos navarros',
    };
  }
  return {
    areaCls: 'bg-slateBlueLight text-slateBlue border-slateBlue/25',
    df67Detail: 'Pensamiento histórico, fuentes y memoria foral de Navarra',
    of64Detail: 'Evaluación continua de análisis histórico y cronológico',
    df72Detail: 'DUA e inclusión educativa en Situaciones de Aprendizaje',
  };
}

export const ScreenPlanner: React.FC<ScreenPlannerProps> = ({
  topics,
  targetTopics,
  tribunal,
  normativa = [],
  completedMilestones,
  onToggleTopicSelection,
  onBatchSetTopicsSelected,
  onToggleTopicStudied,
  onChangeTopicTanda,
  onUpdateAulaApplication,
  onToggleMilestone,
  onOpenTopicWorkspace,
  onBackToDiagnostic,
  onGoToDashboard,
  onApplySynergySelection,
}) => {
  type PlannerTab =
    | 'all'
    | 'selection'
    | 'geo_historia'
    | 'arte'
    | 'navarra';

  const [filterMode, setFilterMode] = useState<PlannerTab>('all');
  const [tandaFilter, setTandaFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('cards');
  const [defaultCardsExpanded, setDefaultCardsExpanded] = useState(false);
  const [cardExpandOverrides, setCardExpandOverrides] = useState<Record<string, boolean>>({});
  const [selectedClusterFilter, setSelectedClusterFilter] = useState<string | null>(null);
  const [showSynergyGuide, setShowSynergyGuide] = useState(false);
  const [synergyNotice, setSynergyNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMatrixOpen, setIsMatrixOpen] = useState(false);
  const [matrixScope, setMatrixScope] = useState<'all' | 'selected'>('selected');
  const [viewingNormativa, setViewingNormativa] = useState<NormativaItem | null>(null);

  useEffect(() => {
    if (!synergyNotice) return;
    const t = window.setTimeout(() => setSynergyNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [synergyNotice]);

  const selectedTopics = useMemo(() => topics.filter((t) => t.selected), [topics]);

  const activeNormativas = useMemo(
    () => normativa.filter((n) => n.verified),
    [normativa]
  );

  const activeUploadedNormativas = useMemo(
    () => activeNormativas.filter((n) => n.isUploaded),
    [activeNormativas]
  );

  const activeNormCodes = useMemo(() => {
    const active = new Set<string>();
    for (const n of activeNormativas) {
      active.add(n.code);
    }
    return active;
  }, [activeNormativas]);

  const isNormActive = (needle: string) => {
    if (normativa.length === 0) return true;
    for (const code of activeNormCodes) {
      if (code.toLowerCase().includes(needle.toLowerCase())) return true;
    }
    return false;
  };

  const synergyMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getTopicSynergyInfo>>();
    for (const t of topics) {
      map.set(t.id, getTopicSynergyInfo(t, topics));
    }
    return map;
  }, [topics]);

  const blockCounts = useMemo(() => {
    let geo = 0;
    let hist = 0;
    let arte = 0;
    let navarra = 0;
    for (const t of topics) {
      const b = classifyTopicMacroBlock4(t);
      if (b === 'Geografía') geo += 1;
      else if (b === 'Historia del Arte') arte += 1;
      else hist += 1;
      if (t.isNavarraSpecific) navarra += 1;
    }
    return { geo, hist, geoHist: geo + hist, arte, navarra };
  }, [topics]);

  const currentSelectionDiagnostics = useMemo(() => {
    const counts: Record<MacroBlock4, number> = {
      Geografía: 0,
      Historia: 0,
      'Historia del Arte': 0,
      'Mundo Actual': 0,
    };
    let connectedSelectedCount = 0;

    for (const t of selectedTopics) {
      counts[classifyTopicMacroBlock4(t)] += 1;
      const syn = synergyMap.get(t.id);
      if (syn && syn.connectedTopics.some((c) => c.selected)) {
        connectedSelectedCount += 1;
      }
    }

    const emptyBlocks = (Object.keys(counts) as MacroBlock4[]).filter(
      (b) => counts[b] === 0 && topics.some((t) => classifyTopicMacroBlock4(t) === b)
    );

    return {
      blockCounts: counts,
      connectedSelectedCount,
      emptyBlocks,
    };
  }, [selectedTopics, synergyMap, topics]);

  const recommendedPreview = useMemo(
    () => buildRecommendedSynergySelection(topics, targetTopics),
    [topics, targetTopics]
  );

  const filteredCards = useMemo(() => {
    const q = normalizeSearchText(searchQuery.trim());
    const matched = topics.filter((t) => {
      const block4 = classifyTopicMacroBlock4(t);
      const syn = synergyMap.get(t.id);
      if (selectedClusterFilter && syn?.clusterId !== selectedClusterFilter) return false;
      if (filterMode === 'selection' && !t.selected) return false;
      if (filterMode === 'geo_historia' && block4 === 'Historia del Arte') return false;
      if (filterMode === 'arte' && block4 !== 'Historia del Arte') return false;
      if (filterMode === 'navarra' && !t.isNavarraSpecific) return false;
      if (tandaFilter !== 'all' && t.tanda !== tandaFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        normalizeSearchText(t.number).includes(q) ||
        normalizeSearchText(`tema ${t.number}`).includes(q) ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.block).includes(q) ||
        normalizeSearchText(syn?.clusterName || '').includes(q)
      );
    });
    return sortTopicsSelectedFirstNumeric(matched);
  }, [
    topics,
    filterMode,
    tandaFilter,
    statusFilter,
    selectedClusterFilter,
    searchQuery,
    synergyMap,
  ]);

  const matrixTopics = useMemo(() => {
    const base = matrixScope === 'selected' ? selectedTopics : topics;
    const q = normalizeSearchText(searchQuery.trim());
    const matched = base.filter((t) => {
      const block4 = classifyTopicMacroBlock4(t);
      if (filterMode === 'selection' && !t.selected) return false;
      if (filterMode === 'geo_historia' && block4 === 'Historia del Arte') return false;
      if (filterMode === 'arte' && block4 !== 'Historia del Arte') return false;
      if (filterMode === 'navarra' && !t.isNavarraSpecific) return false;
      if (tandaFilter !== 'all' && t.tanda !== tandaFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      const bodyText = stripHtmlToPlainText(t.body || t.jsonContent || '');
      return (
        normalizeSearchText(t.number).includes(q) ||
        normalizeSearchText(`tema ${t.number}`).includes(q) ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.block).includes(q) ||
        normalizeSearchText(bodyText).includes(q)
      );
    });
    return sortTopicsSelectedFirstNumeric(matched);
  }, [
    matrixScope,
    selectedTopics,
    topics,
    filterMode,
    tandaFilter,
    statusFilter,
    searchQuery,
  ]);

  const totalTopicsForProb = tribunal?.totalTopics || topics.length || 72;
  const ballsDrawnForProb = tribunal?.ballsDrawn || 5;
  const selectedLotteryProb = calculateAtLeastOneProbability(
    totalTopicsForProb,
    selectedTopics.length,
    ballsDrawnForProb
  );
  const targetLotteryProb = calculateAtLeastOneProbability(
    totalTopicsForProb,
    targetTopics,
    ballsDrawnForProb
  );

  const activeClusterCount = useMemo(() => {
    const clusterIds = new Set<string>();
    for (const t of selectedTopics) {
      const syn = synergyMap.get(t.id);
      if (syn?.clusterId) clusterIds.add(syn.clusterId);
    }
    return clusterIds.size;
  }, [selectedTopics, synergyMap]);

  const unselectedVisibleIds = useMemo(
    () => filteredCards.filter((t) => !t.selected).map((t) => t.id),
    [filteredCards]
  );
  const selectedVisibleIds = useMemo(
    () => filteredCards.filter((t) => t.selected).map((t) => t.id),
    [filteredCards]
  );
  const hasActiveFilters =
    filterMode !== 'all' ||
    tandaFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(selectedClusterFilter) ||
    Boolean(searchQuery.trim());

  const tandaStats = ([1, 2, 3, 4] as const).map((tandaNum) => {
    const items = selectedTopics.filter((t) => t.tanda === tandaNum);
    const readyCount = items.filter((t) => t.status === 'ready').length;
    const draftingCount = items.filter((t) => t.status === 'drafting').length;
    const total = Math.max(1, items.length);
    const readyPct = Math.round((readyCount / total) * 100);
    const draftingPct = Math.round((draftingCount / total) * 100);
    return {
      tandaNum,
      count: items.length,
      readyCount,
      draftingCount,
      readyPct,
      draftingPct,
    };
  });

  const pacePlan = useMemo(
    () =>
      computeStudyPacePlan({
        daysUntilExam: tribunal?.daysUntilExam,
        weeklyStudyHours: tribunal?.weeklyStudyHours,
        targetTopics,
        tandaTopicCounts: [
          tandaStats[0].count,
          tandaStats[1].count,
          tandaStats[2].count,
          tandaStats[3].count,
        ],
      }),
    [
      tribunal?.daysUntilExam,
      tribunal?.weeklyStudyHours,
      targetTopics,
      tandaStats,
    ]
  );

  const viabilityBadgeCls =
    pacePlan.viability === 'Óptimo'
      ? 'bg-salviaLight text-salvia border-salvia/30'
      : pacePlan.viability === 'Ajustado'
        ? 'bg-amberLight text-amberAlert border-amberAlert/35'
        : 'bg-red-100 text-red-700 border-red-300';


  return (
    <section className="space-y-3">
      {/* Cabecera Superior en 2 Columnas: Col 1 (Fase 2 + Semanas + Tandas) | Col 2 (Mi Selección Estratégica) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch">
        {/* Columna 1: FASE 2, Planificador Estratégico, Semanas y Cajas de Tandas */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="text-[10px] font-mono font-bold text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded">
                  FASE 2
                </span>
                <h1 className="text-sm font-bold text-ink truncate">
                  Planificador Estratégico · Sinergia 2x1
                </h1>
              </div>
              <span
                className={`text-[11px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                  selectedTopics.length >= targetTopics
                    ? 'bg-salviaLight text-salvia border-salvia/30'
                    : 'bg-amberLight text-amberAlert border-amberAlert/30'
                }`}
              >
                {selectedTopics.length}/{targetTopics} asignados
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-inkMuted">
              <div className="inline-flex items-center gap-1.5 flex-wrap">
                <CalendarClock className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                <span>
                  <strong className="font-mono text-slateBlue">{pacePlan.weeklyStudyHours} h/sem</strong> ·{' '}
                  <strong className="font-mono text-ink">{pacePlan.daysUntilExam} d</strong> ({pacePlan.totalWeeks} sem.) ·{' '}
                  <strong className="font-mono text-salvia">
                    {pacePlan.topicsPerWeek.toString().replace('.', ',')} t/sem
                  </strong>
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-inkMuted inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slateBlue" />
                  {pacePlan.hoursPerTargetTopic} h/tema
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full border font-bold text-[9px] uppercase tracking-wider ${viabilityBadgeCls}`}
                >
                  {pacePlan.viability}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-1.5 text-[11px]">
            {pacePlan.tandas.map((ts, idx) => (
              <div
                key={ts.tandaNum}
                className="rounded-md bg-paper border border-slate-200 px-2 py-1 flex items-center justify-between gap-1"
              >
                <div className="min-w-0 leading-tight">
                  <span className="font-bold text-ink block truncate">
                    T{ts.tandaNum} ({tandaStats[idx].count})
                  </span>
                  <span className="text-[9.5px] font-mono text-inkMuted block truncate">
                    Sem {ts.startWeek}–{ts.endWeek}
                  </span>
                </div>
                <span className="font-mono font-bold text-slateBlue text-[9.5px] bg-slateBlueLight px-1 py-0.5 rounded whitespace-nowrap shrink-0">
                  {ts.topicsPerWeek.toString().replace('.', ',')} t/s
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Columna 2: Mi Selección Estratégica · Conexión entre Temas y Probabilidad */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <Compass className="w-3.5 h-3.5 text-salvia shrink-0" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                Mi Selección Estratégica
              </h2>
              <span className="text-[10.5px] font-mono text-salvia font-semibold tabular-nums">
                {currentSelectionDiagnostics.connectedSelectedCount}/{selectedTopics.length} en 2x1 ·{' '}
                {activeClusterCount} bloques
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSynergyGuide((v) => !v)}
              className="text-[11px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{showSynergyGuide ? 'Ocultar mapa' : 'Mapa 7 familias'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showSynergyGuide ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-md bg-paper border border-slate-200/90 p-2 space-y-0.5">
              <div className="flex items-center gap-1 font-bold text-slateBlue text-[10.5px]">
                <GitBranch className="w-3 h-3 shrink-0" />
                <span>Conexión entre temas</span>
              </div>
              <p className="text-[11px] text-inkMuted leading-snug">
                Tus <strong className="text-ink font-mono">{selectedTopics.length}</strong> temas comparten marcos teóricos, referencias forales y recursos reutilizables en tema y{' '}
                <strong className="text-ink">supuesto práctico</strong>.
              </p>
            </div>

            <div className="rounded-md bg-paper border border-slate-200/90 p-2 space-y-0.5">
              <div className="flex items-center gap-1 font-bold text-salvia text-[10.5px]">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>Porqué estratégico</span>
              </div>
              <p className="text-[11px] text-inkMuted leading-snug">
                <strong className="text-ink font-mono">{targetTopics}</strong> temas equilibrados:{' '}
                <strong className="text-salvia font-mono">
                  {selectedLotteryProb}% actual · {targetLotteryProb}% meta ({ballsDrawnForProb} bolas)
                </strong>{' '}
                ajustado a ~{pacePlan.hoursPerTargetTopic} h/tema.
              </p>
            </div>
          </div>
        </div>

        {showSynergyGuide && (
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2.5">
            {/* 3 criterios estratégicos */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg bg-paper border border-slate-200 p-2 space-y-0.5">
                <div className="flex items-center gap-1.5 font-bold text-slateBlue">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>1. Escudo en los 4 bloques</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Reparte tu meta de <strong>{targetTopics} temas</strong> proporcionalmente entre Geografía, Historia, H.ª del Arte y Mundo Actual para que ninguna extracción de 5 bolas te deje sin opción.
                </p>
              </div>
              <div className="rounded-lg bg-paper border border-slate-200 p-2 space-y-0.5">
                <div className="flex items-center gap-1.5 font-bold text-salvia">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>2. Cadenas &ldquo;Sinergia 2x1&rdquo;</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Agrupa temas encadenados (ej. Relieve T04 → Clima T05 → Ríos T06) para reutilizar Introducción, datos territoriales y Situación de Aprendizaje.
                </p>
              </div>
              <div className="rounded-lg bg-paper border border-slate-200 p-2 space-y-0.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>3. Clave Navarra + Trabajo previo</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Prioriza temas con alto valor diferencial ante tribunal navarro (T04, T05, T14, T25, T35, T36, T68, T72) y conserva tus borradores previos.
                </p>
              </div>
            </div>

            {/* Diagnóstico de selección actual + botón Aplicar selección recomendada */}
            <div className="rounded-lg border border-slateBlue/25 bg-slateBlueLight/25 p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-ink flex items-center gap-1.5 flex-wrap">
                  <span>Reparto de tus {selectedTopics.length} temas:</span>
                  {(['Geografía', 'Historia', 'Historia del Arte', 'Mundo Actual'] as MacroBlock4[]).map(
                    (blockName) => {
                      const count = currentSelectionDiagnostics.blockCounts[blockName];
                      const recCount = recommendedPreview.blockCounts[blockName];
                      return (
                        <span
                          key={blockName}
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                            count === 0
                              ? 'bg-amberLight text-amberAlert border-amberAlert/40 font-bold'
                              : 'bg-white text-ink border-slate-200'
                          }`}
                        >
                          {blockName}: {count} (rec. {recCount})
                        </span>
                      );
                    }
                  )}
                </div>
                {currentSelectionDiagnostics.emptyBlocks.length > 0 ? (
                  <p className="text-[11px] text-amber-800 font-medium">
                    Aviso estratégico: tienes 0 temas seleccionados en{' '}
                    <strong>{currentSelectionDiagnostics.emptyBlocks.join(', ')}</strong>.
                  </p>
                ) : (
                  <p className="text-[11px] text-inkMuted">
                    Cobertura equilibrada en los 4 bloques. Puedes ajustar abajo o recalcular para {targetTopics} temas.
                  </p>
                )}
              </div>

              {onApplySynergySelection && (
                <button
                  type="button"
                  onClick={() => {
                    onApplySynergySelection();
                    setSynergyNotice(
                      `Selección equilibrada aplicada (${targetTopics} temas repartidos en los 4 bloques y 7 clústeres de sinergia 2x1).`
                    );
                  }}
                  className="h-7 px-2.5 rounded-md bg-salvia hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Aplicar selección ({targetTopics} temas)</span>
                </button>
              )}
            </div>

            {synergyNotice && (
              <p className="text-[11px] font-medium text-salvia bg-salviaLight/60 border border-salvia/30 rounded-lg px-3 py-1.5">
                {synergyNotice}
              </p>
            )}

            {/* Mapa de las 7 familias de conexión */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted">
                  7 Familias de Conexión entre Temas (clic para filtrar)
                </span>
                {selectedClusterFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedClusterFilter(null)}
                    className="text-[10px] font-semibold text-slateBlue hover:underline cursor-pointer"
                  >
                    Quitar filtro de familia
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {SYNERGY_CLUSTERS.map((cluster) => {
                  const clusterTopics = topics.filter(
                    (t) => synergyMap.get(t.id)?.clusterId === cluster.id
                  );
                  const selectedInCluster = clusterTopics.filter((t) => t.selected).length;
                  const isActiveCluster = selectedClusterFilter === cluster.id;

                  return (
                    <button
                      key={cluster.id}
                      type="button"
                      onClick={() =>
                        setSelectedClusterFilter((curr) =>
                          curr === cluster.id ? null : cluster.id
                        )
                      }
                      className={`text-left rounded-lg p-2 border transition-all cursor-pointer space-y-0.5 ${
                        isActiveCluster
                          ? 'border-slateBlue bg-slateBlueLight/35 ring-1 ring-slateBlue/30'
                          : 'border-slate-200 bg-paper hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${cluster.badgeCls}`}
                        >
                          {cluster.shortTag}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-inkMuted">
                          {selectedInCluster}/{clusterTopics.length} selecc.
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-ink leading-tight">
                        {cluster.name}
                      </p>
                      <p className="text-[10px] text-inkMuted leading-snug">
                        <strong className="text-ink">Conexión:</strong> {cluster.whyConnected}
                      </p>
                      <p className="text-[10px] text-salvia leading-snug">
                        <strong>2x1 reutilizable:</strong> {cluster.reusableAnchor}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sección Principal de Temas: Filtros Compactos + Tarjetas / Lista */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2.5">
        {/* Cabecera + Selector de Vista */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              Temario Oficial ({filteredCards.length}/{topics.length} temas)
            </h2>
            <span className="text-[11px] text-inkMuted hidden md:inline">
              · Seleccionados primero. Pulsa ✓ al completar cada tema.
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {viewMode === 'cards' && (
              <button
                type="button"
                onClick={() => {
                  const allOpen =
                    filteredCards.length > 0 &&
                    filteredCards.every((t) => cardExpandOverrides[t.id] ?? defaultCardsExpanded);
                  setDefaultCardsExpanded(!allOpen);
                  setCardExpandOverrides({});
                }}
                className="h-7 px-2 rounded-md border border-slate-200 bg-paper hover:bg-slate-100 text-[11px] font-semibold text-ink inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                title="Contraer o desplegar el detalle de las tarjetas"
              >
                {filteredCards.length > 0 &&
                filteredCards.every((t) => cardExpandOverrides[t.id] ?? defaultCardsExpanded) ? (
                  <>
                    <ChevronsDownUp className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>Contraer</span>
                  </>
                ) : (
                  <>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>Desplegar</span>
                  </>
                )}
              </button>
            )}

            <div className="inline-flex rounded-md border border-slate-200 bg-paper p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`h-6 px-2 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-slateBlue text-white shadow-xs'
                    : 'text-inkMuted hover:text-ink'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>Tarjetas</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`h-6 px-2 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-slateBlue text-white shadow-xs'
                    : 'text-inkMuted hover:text-ink'
                }`}
              >
                <List className="w-3 h-3" />
                <span>Lista</span>
              </button>
            </div>
          </div>
        </div>

        {/* Barra Única Compacta de Filtros en una sola línea */}
        <div className="rounded-lg border border-slate-200 bg-paper px-2 py-1.5">
          <div className="flex items-center gap-1 flex-nowrap overflow-x-auto custom-scroll text-[10.5px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted inline-flex items-center gap-1 shrink-0">
              <Filter className="w-3 h-3 text-slateBlue" />
              <span>Bloque:</span>
            </span>

            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`h-6 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-slateBlue text-white shadow-xs'
                  : 'bg-white text-inkMuted hover:text-ink border border-slate-200'
              }`}
            >
              Todos ({topics.length})
            </button>

            <button
              type="button"
              onClick={() => setFilterMode((curr) => (curr === 'selection' ? 'all' : 'selection'))}
              className={`h-6 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                filterMode === 'selection'
                  ? 'bg-salvia text-white shadow-xs'
                  : 'bg-white text-salvia hover:bg-salviaLight/40 border border-salvia/30'
              }`}
            >
              <Star className="w-2.5 h-2.5 fill-current shrink-0" />
              <span>Mi Sel. ({selectedTopics.length}/{targetTopics})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilterMode((curr) => (curr === 'geo_historia' ? 'all' : 'geo_historia'))
              }
              className={`h-6 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'geo_historia'
                  ? 'bg-slateBlue text-white shadow-xs'
                  : 'bg-white text-inkMuted hover:text-ink border border-slate-200'
              }`}
            >
              Geo/Hist ({blockCounts.geoHist})
            </button>

            <button
              type="button"
              onClick={() => setFilterMode((curr) => (curr === 'arte' ? 'all' : 'arte'))}
              className={`h-6 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'arte'
                  ? 'bg-amber-700 text-white shadow-xs'
                  : 'bg-white text-inkMuted hover:text-ink border border-slate-200'
              }`}
            >
              Arte ({blockCounts.arte})
            </button>

            <button
              type="button"
              onClick={() => setFilterMode((curr) => (curr === 'navarra' ? 'all' : 'navarra'))}
              className={`h-6 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'navarra'
                  ? 'bg-blue-800 text-white shadow-xs'
                  : 'bg-white text-inkMuted hover:text-ink border border-slate-200'
              }`}
            >
              Navarra ({blockCounts.navarra})
            </button>

            <span className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Desplegable de Tanda */}
            <select
              value={tandaFilter}
              onChange={(e) => {
                const v = e.target.value;
                setTandaFilter(v === 'all' ? 'all' : (Number(v) as 1 | 2 | 3 | 4));
              }}
              aria-label="Filtrar por tanda"
              className="compact-select h-6 px-1.5 rounded-md text-[10.5px] font-semibold bg-white text-ink border border-slate-200 hover:border-slate-300 focus:outline-none focus:border-slateBlue shrink-0 cursor-pointer"
            >
              <option value="all">Tanda: Todas</option>
              <option value={1}>Tanda 1</option>
              <option value={2}>Tanda 2</option>
              <option value={3}>Tanda 3</option>
              <option value={4}>Tanda 4</option>
            </select>

            <span className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Filtro por Estado */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted shrink-0">
                Estado:
              </span>
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pending', label: 'Pendiente' },
                  { id: 'drafting', label: 'En curso' },
                  { id: 'ready', label: 'Completado' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    setStatusFilter((curr) => (curr === st.id ? 'all' : st.id))
                  }
                  className={`h-6 px-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    statusFilter === st.id
                      ? 'bg-salvia text-white'
                      : 'bg-white text-inkMuted hover:text-ink border border-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <span className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Grupo compacto indivisible: Buscador + Sel + Quitar + Limpiar */}
            <div className="flex items-center gap-1 shrink-0 ml-auto">
              <div className="relative shrink-0">
                <Search className="w-3 h-3 text-inkMuted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar título..."
                  aria-label="Buscar temas en el Planificador"
                  className="!h-6 !py-0 !pl-6 !pr-5 !text-[11px] w-28 xl:w-32 bg-white border border-slate-200 rounded-md text-ink placeholder:text-inkLight focus:outline-none focus:border-slateBlue"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded text-inkMuted hover:text-ink cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              {onBatchSetTopicsSelected && filteredCards.length > 0 && (
                <>
                  {unselectedVisibleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onBatchSetTopicsSelected(unselectedVisibleIds, true)}
                      className="h-6 px-1.5 rounded-md bg-salvia hover:bg-emerald-800 text-white text-[10.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      title="Añadir todos los temas filtrados actuales a Mi Selección"
                    >
                      +Sel. ({unselectedVisibleIds.length})
                    </button>
                  )}
                  {hasActiveFilters && selectedVisibleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onBatchSetTopicsSelected(selectedVisibleIds, false)}
                      className="h-6 px-1.5 rounded-md bg-white hover:bg-slate-100 text-inkMuted hover:text-ink border border-slate-200 text-[10.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      title="Quitar los temas filtrados actuales de Mi Selección"
                    >
                      Quitar ({selectedVisibleIds.length})
                    </button>
                  )}
                </>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all');
                    setTandaFilter('all');
                    setStatusFilter('all');
                    setSelectedClusterFilter(null);
                    setSearchQuery('');
                  }}
                  className="h-6 px-1.5 rounded-md text-[10.5px] font-semibold text-slateBlue hover:bg-slateBlueLight/50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>

        {topics.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-paper space-y-2">
            <p className="text-xs font-semibold text-ink">
              Todavía no tienes temas cargados en tu espacio.
            </p>
            <p className="text-[11px] text-inkMuted">
              Sube tu archivo JSON de temario en 1. Diagnóstico para rellenar el Planificador.
            </p>
            <button
              type="button"
              onClick={onBackToDiagnostic}
              className="px-3 py-1.5 rounded-md bg-slateBlue hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
            >
              Ir a 1. Diagnóstico
            </button>
          </div>
        ) : filteredCards.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-paper space-y-2">
            <p className="text-xs font-semibold text-ink">
              No se encontraron temas en este filtro
              {searchQuery ? ` para "${searchQuery}"` : ''}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterMode('all');
                setTandaFilter('all');
                setStatusFilter('all');
                setSelectedClusterFilter(null);
              }}
              className="text-xs font-semibold text-slateBlue hover:underline cursor-pointer"
            >
              Mostrar todos los {topics.length} temas
            </button>
          </div>
        ) : viewMode === 'list' ? (
          /* MODO LISTA COMPACTA (sin volcar texto largo completo) */
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs">
            <div className="overflow-x-auto custom-scroll touch-pan-x">
              <table className="w-full text-left text-xs">
                <thead className="bg-paper border-b border-slate-200 text-inkMuted font-semibold text-[11px]">
                  <tr>
                    <th className="py-2 px-2.5 text-center w-10">Sel.</th>
                    <th className="py-2 px-2.5 whitespace-nowrap w-20">Tema</th>
                    <th className="py-2 px-3">Título Oficial y Resumen</th>
                    <th className="py-2 px-2.5 whitespace-nowrap hidden md:table-cell w-36">Bloque</th>
                    <th className="py-2 px-2.5 whitespace-nowrap w-24">Tanda</th>
                    <th className="py-2 px-2.5 whitespace-nowrap w-28">Estudiado</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap w-24">Editor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {filteredCards.map((topic) => {
                    const syn = synergyMap.get(topic.id) ?? getTopicSynergyInfo(topic, topics);
                    const block4 = classifyTopicMacroBlock4(topic);
                    const briefSummary = getTopicBriefSummary(topic, syn);
                    const isReady = topic.status === 'ready';
                    const statusLabel = isReady
                      ? 'Completado'
                      : topic.status === 'drafting'
                        ? 'En curso'
                        : 'Pendiente';

                    return (
                      <tr
                        key={topic.id}
                        className={`transition-colors ${
                          topic.selected
                            ? 'bg-salviaLight/15 hover:bg-salviaLight/25'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleTopicSelection(topic.id)}
                            className="p-1 rounded text-slate-500 hover:text-slate-800 cursor-pointer"
                            title={
                              topic.selected
                                ? 'Tema seleccionado (clic para desmarcar)'
                                : 'Clic para seleccionar tema'
                            }
                          >
                            {topic.selected ? (
                              <CheckSquare className="w-4 h-4 text-salvia" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-300 hover:text-slate-500" />
                            )}
                          </button>
                        </td>

                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-bold text-slateBlue tabular-nums">
                            Tema {topic.number}
                          </span>
                        </td>

                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onOpenTopicWorkspace(topic.id)}
                            className="text-left font-bold text-xs text-ink hover:text-slateBlue cursor-pointer leading-snug block"
                          >
                            {topic.title}
                          </button>
                          <p className="text-[11px] text-inkMuted mt-0.5 line-clamp-1">
                            {briefSummary}
                          </p>
                        </td>

                        <td className="py-2 px-2.5 whitespace-nowrap hidden md:table-cell text-[11px] text-inkMuted">
                          {block4}
                        </td>

                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <select
                            value={topic.tanda}
                            onChange={(e) =>
                              onChangeTopicTanda(topic.id, Number(e.target.value) as 1 | 2 | 3 | 4)
                            }
                            aria-label={`Tanda del tema ${topic.number}`}
                            className="compact-select font-mono text-[10px] text-ink bg-white border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-slateBlue cursor-pointer"
                          >
                            <option value={1}>Tanda 1</option>
                            <option value={2}>Tanda 2</option>
                            <option value={3}>Tanda 3</option>
                            <option value={4}>Tanda 4</option>
                          </select>
                        </td>

                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onToggleTopicStudied(topic.id)}
                              aria-pressed={isReady}
                              className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                isReady
                                  ? 'bg-salvia text-white border-salvia hover:bg-emerald-800'
                                  : 'bg-white text-slate-400 border-slate-200 hover:border-salvia/60 hover:text-salvia'
                              }`}
                              title={
                                isReady
                                  ? 'Tema completado (clic para desmarcar)'
                                  : 'Marcar tema como completado (✓)'
                              }
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                            <span
                              className={`text-[10px] ${
                                isReady
                                  ? 'text-salvia font-semibold'
                                  : topic.status === 'drafting'
                                    ? 'text-amberAlert font-semibold'
                                    : 'text-inkMuted'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                        </td>

                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenTopicWorkspace(topic.id)}
                            className="px-2 py-1 bg-slateBlue/10 hover:bg-slateBlue hover:text-white text-slateBlue rounded text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Abrir en Espacio Tema"
                          >
                            <span>Abrir</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* MODO TARJETAS COMPACTAS: solo Título oficial + Breve descripción (1-2 líneas) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {filteredCards.map((topic) => {
              const isExpanded = cardExpandOverrides[topic.id] ?? defaultCardsExpanded;
              const syn = isExpanded
                ? (synergyMap.get(topic.id) ?? getTopicSynergyInfo(topic, topics))
                : undefined;
              const block4 = isExpanded ? classifyTopicMacroBlock4(topic) : '';
              const briefSummary = isExpanded ? getTopicBriefSummary(topic, syn) : '';
              const isReady = topic.status === 'ready';
              const isDrafting = topic.status === 'drafting';
              const statusLabel = isReady
                ? 'Completado'
                : isDrafting
                  ? 'En curso'
                  : 'Pendiente';

              return (
                <div
                  key={topic.id}
                  className={`rounded-lg transition-colors flex flex-col justify-between ${
                    isExpanded ? 'p-2.5 sm:p-3' : 'p-2'
                  } ${
                    topic.selected
                      ? 'border border-salvia/45 bg-white shadow-2xs'
                      : 'border border-slate-200 bg-paper/70 opacity-90 hover:opacity-100'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTopicSelection(topic.id)}
                          aria-pressed={topic.selected}
                          className="p-0.5 rounded text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                          title={
                            topic.selected
                              ? 'En Mi Selección (clic para quitar)'
                              : 'Añadir a Mi Selección'
                          }
                        >
                          {topic.selected ? (
                            <CheckSquare className="w-4 h-4 text-salvia" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300 hover:text-slate-500" />
                          )}
                        </button>
                        <span className="font-mono text-[11px] font-bold text-slateBlue tabular-nums whitespace-nowrap">
                          Tema {topic.number}
                        </span>
                        {isExpanded && (
                          <>
                            <span className="text-slate-300 text-[10px]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[10px] text-inkMuted truncate">
                              {block4}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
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
                          onClick={() =>
                            setCardExpandOverrides((prev) => ({
                              ...prev,
                              [topic.id]: !isExpanded,
                            }))
                          }
                          aria-expanded={isExpanded}
                          title={isExpanded ? 'Contraer tarjeta' : 'Desplegar detalle'}
                          aria-label={
                            isExpanded
                              ? `Contraer Tema ${topic.number}`
                              : `Desplegar Tema ${topic.number}`
                          }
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
                      onClick={() => onOpenTopicWorkspace(topic.id)}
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
                    <div className="mt-2 pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <select
                          value={topic.tanda}
                          onChange={(e) =>
                            onChangeTopicTanda(topic.id, Number(e.target.value) as 1 | 2 | 3 | 4)
                          }
                          aria-label={`Tanda del tema ${topic.number}`}
                          className="font-mono text-[10px] text-ink bg-white border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-slateBlue cursor-pointer"
                        >
                          <option value={1}>Tanda 1</option>
                          <option value={2}>Tanda 2</option>
                          <option value={3}>Tanda 3</option>
                          <option value={4}>Tanda 4</option>
                        </select>
                        <span
                          className={`whitespace-nowrap ${
                            isReady
                              ? 'text-salvia font-semibold'
                              : isDrafting
                                ? 'text-amberAlert font-semibold'
                                : 'text-inkMuted'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenTopicWorkspace(topic.id)}
                        className="font-semibold text-slateBlue hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Abrir</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tabla Matriz de Conexión: Temario ↔ Normativa Foral (Colapsable) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsMatrixOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsMatrixOpen((v) => !v);
            }
          }}
          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 transition-colors select-none"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <ChevronDown
              className={`w-4 h-4 text-slateBlue transition-transform duration-200 ${
                isMatrixOpen ? 'rotate-180' : ''
              }`}
            />
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
              Matriz de Conexión: Temario ↔ Normativa Foral ({matrixTopics.length} temas)
            </h3>
            <span className="text-[10px] font-mono text-salvia font-semibold bg-salviaLight/50 px-2 py-0.5 rounded border border-salvia/30">
              DF 67/2022 · OF 64/2022 · DF 72/2021
            </span>
          </div>

          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {isMatrixOpen && (
              <div className="flex items-center gap-1.5 text-[11px] mr-2">
                <button
                  type="button"
                  onClick={() => setMatrixScope('selected')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    matrixScope === 'selected'
                      ? 'bg-salvia text-white'
                      : 'bg-paperDark text-inkMuted hover:text-ink'
                  }`}
                >
                  Seleccionados ({selectedTopics.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixScope('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    matrixScope === 'all'
                      ? 'bg-slateBlue text-white'
                      : 'bg-paperDark text-inkMuted hover:text-ink'
                  }`}
                >
                  Ver todos ({topics.length})
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsMatrixOpen((v) => !v)}
              className="text-[11px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isMatrixOpen ? 'Ocultar matriz' : 'Desplegar matriz foral'}</span>
            </button>
          </div>
        </div>

        {isMatrixOpen && (
          <div className="p-4 pt-0 space-y-3 border-t border-slate-100 mt-2">

        {/* Legislación Activa Sincronizada desde 1. Diagnóstico */}
        {activeUploadedNormativas.length > 0 && (
          <div className="rounded-lg border border-slateBlue/25 bg-slateBlueLight/25 p-2.5 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slateBlue block">
              Legislación subida y activa en 1. Diagnóstico (sincronizada en la matriz):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeUploadedNormativas.map((law) => (
                <button
                  key={law.id}
                  type="button"
                  onClick={() => setViewingNormativa(law)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slateBlue/30 text-[11px] font-semibold text-slateBlue hover:bg-slateBlueLight transition-colors cursor-pointer"
                  title="Haz clic para consultar el documento cargado"
                >
                  <FileText className="w-3 h-3 shrink-0" />
                  <span>{law.fileName || law.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Resumen normativo por grandes bloques */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
            <span className="font-bold text-emerald-900 block">
              Bloques de Geografía ({blockCounts.geo} temas)
            </span>
            <span className="text-emerald-800/90">
              DF 67/2022 (Territorio y sostenibilidad) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
          <div className="rounded-lg border border-slateBlue/25 bg-slateBlueLight/45 p-2.5">
            <span className="font-bold text-slateBlue block">
              Bloques de Historia ({blockCounts.hist} temas)
            </span>
            <span className="text-slateBlue/90">
              DF 67/2022 (Pensamiento histórico y fueros) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
            <span className="font-bold text-amber-900 block">
              Bloque Historia del Arte ({blockCounts.arte} temas)
            </span>
            <span className="text-amber-900/90">
              DF 67/2022 (Expresión cultural y patrimonio) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
        </div>

        <div className="md:hidden text-[10px] font-medium text-inkMuted flex items-center justify-between px-0.5">
          <span>← Desliza la tabla horizontalmente →</span>
        </div>
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto custom-scroll touch-pan-x border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-paper border-b border-slate-200 text-inkMuted font-semibold text-[11px]">
              <tr>
                <th className="py-2.5 px-3 min-w-[260px]">Tema</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Bloque / Área</th>
                <th className="py-2.5 px-3 min-w-[270px]">Normativa Foral Aplicable (Navarra)</th>
                <th className="py-2.5 px-3 min-w-[220px]">Aplicación Práctica / Aula Navarra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {matrixTopics.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-4 text-center text-inkMuted">
                    No hay temas seleccionados que coincidan con el filtro actual. Activa temas arriba o pulsa &ldquo;Ver todos&rdquo;.
                  </td>
                </tr>
              ) : (
                matrixTopics.map((topic) => {
                  const area = classifyMacroArea(topic);
                  const linkage = getNormativaLinkageForArea(area);
                  const df67Active = isNormActive('67/2022');
                  const of64Active = isNormActive('64/2022');
                  const df72Active = isNormActive('72/2021');
                  const extraActiveNorms = activeNormativas.filter(
                    (n) =>
                      !['df-67-2022', 'of-64-2022', 'df-72-2021'].includes(n.id)
                  );

                  return (
                    <tr key={topic.id} className="hover:bg-paper/70 transition-colors align-top">
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenTopicWorkspace(topic.id)}
                          className="text-left font-semibold text-slateBlue hover:underline leading-snug flex items-start gap-1.5 cursor-pointer"
                        >
                          <span className="font-mono font-bold shrink-0">
                            Tema {topic.number}:
                          </span>
                          <span className="text-ink hover:text-slateBlue font-semibold">
                            {topic.title}
                          </span>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border mb-1 ${linkage.areaCls}`}
                        >
                          {area}
                        </span>
                        <div className="text-[10px] text-inkMuted">{topic.block}</div>
                      </td>
                      <td className="py-2.5 px-3 space-y-1">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                              df67Active
                                ? 'bg-salviaLight/70 text-salvia border-salvia/30 font-semibold'
                                : 'bg-slate-100 text-inkMuted border-slate-200'
                            }`}
                          >
                            Decreto Foral 67/2022
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                              of64Active
                                ? 'bg-salviaLight/70 text-salvia border-salvia/30 font-semibold'
                                : 'bg-slate-100 text-inkMuted border-slate-200'
                            }`}
                          >
                            Orden Foral 64/2022
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                              df72Active
                                ? 'bg-salviaLight/70 text-salvia border-salvia/30 font-semibold'
                                : 'bg-slate-100 text-inkMuted border-slate-200'
                            }`}
                          >
                            Decreto Foral 72/2021
                          </span>
                          {extraActiveNorms.map((extra) => (
                            <button
                              key={extra.id}
                              type="button"
                              onClick={() => setViewingNormativa(extra)}
                              className="px-1.5 py-0.5 rounded font-mono text-[10px] border bg-slateBlueLight text-slateBlue border-slateBlue/30 font-semibold hover:bg-blue-100 inline-flex items-center gap-1 cursor-pointer"
                              title={`Consultar ${extra.fileName || extra.title}`}
                            >
                              <FileText className="w-2.5 h-2.5 shrink-0" />
                              <span>{extra.fileName || extra.code}</span>
                            </button>
                          ))}
                        </div>
                        <p className="text-[10px] text-inkMuted leading-snug">
                          {linkage.df67Detail} · {linkage.of64Detail}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={topic.aulaApplication}
                          onChange={(e) => onUpdateAulaApplication(topic.id, e.target.value)}
                          aria-label={`Aplicación práctica del Tema ${topic.number}`}
                          className="w-full bg-transparent text-[11px] text-inkMuted focus:text-ink border-b border-transparent focus:border-slateBlue focus:outline-none py-0.5"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    )}
  </div>

      {/* Cronograma Visual por Tandas e Hitos de Repaso */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
            Cronograma por Tandas y Curva del Olvido
          </h3>
          <span className="text-[11px] font-mono font-semibold text-slateBlue">
            Tanda 1 (Semanas {pacePlan.tandas[0].startWeek}–{pacePlan.tandas[0].endWeek}) · En Curso
          </span>
        </div>

        <div className="space-y-3.5">
          {/* Tanda 1 */}
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 1: {tandaStats[0].count} Temas Base (Geografía Física y España)
              </span>
              <span className="font-mono text-salvia font-bold tabular-nums">
                {tandaStats[0].readyCount} de {tandaStats[0].count} Listos · Hito de Repaso Activado
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
              <div
                className="bg-salvia h-full transition-all duration-300"
                style={{ width: `${tandaStats[0].readyPct}%` }}
                title="Listos"
              />
              <div
                className="bg-emerald-300 h-full transition-all duration-300"
                style={{ width: `${tandaStats[0].draftingPct}%` }}
                title="En Repaso / Redactando"
              />
            </div>
            <div className="flex justify-between text-[10px] text-inkMuted mt-1.5 font-mono flex-wrap gap-2">
              {[
                { key: 't1-R1', label: 'R1: +24h (Superado)' },
                { key: 't1-R2', label: 'R2: +7 días (Superado)' },
                { key: 't1-R3', label: '★ R3: Folio en Blanco (Hoy)' },
                { key: 't1-R4', label: 'R4: +30 días' },
              ].map((m) => {
                const done = Boolean(completedMilestones?.[m.key]);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onToggleMilestone(m.key)}
                    className={`hover:underline ${
                      done
                        ? 'text-salvia font-semibold'
                        : m.key === 't1-R3'
                          ? 'text-slateBlue font-bold'
                          : 'text-inkMuted'
                    }`}
                  >
                    {done ? `✓ ${m.label.replace(' (Superado)', '')}` : m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tanda 2 */}
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 2: {tandaStats[1].count} Temas Sinergia (Historia Moderna e Instituciones Navarra)
              </span>
              <span className="font-mono text-slateBlue font-bold tabular-nums">
                {tandaStats[1].readyCount} de {tandaStats[1].count} Temas
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
              <div
                className="bg-slateBlue h-full transition-all duration-300"
                style={{
                  width: `${Math.max(8, tandaStats[1].readyPct + tandaStats[1].draftingPct)}%`,
                }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-inkMuted mt-1 font-mono">
              <span>
                Semanas {pacePlan.tandas[1].startWeek} a {pacePlan.tandas[1].endWeek} (
                {pacePlan.tandas[1].weeksDuration} sem.)
              </span>
              <span>
                Inicio simulacro acumulado: {tandaStats[0].count + tandaStats[1].count} temas
              </span>
            </div>
          </div>

          {/* Tandas 3 & 4 */}
          <div className="opacity-80">
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 3 & 4: Arte, Historia Contemporánea y Didáctica Foral (Sem.{' '}
                {pacePlan.tandas[2].startWeek}–{pacePlan.tandas[3].endWeek})
              </span>
              <span className="font-mono text-inkMuted tabular-nums">
                {tandaStats[2].count + tandaStats[3].count} Temas Planificados
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
              <div
                className="bg-slate-400 h-full transition-all duration-300"
                style={{
                  width: `${Math.round(
                    ((tandaStats[2].readyCount +
                      tandaStats[2].draftingCount +
                      tandaStats[3].readyCount) /
                      Math.max(1, tandaStats[2].count + tandaStats[3].count)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center pt-2.5 border-t border-slate-100 gap-2">
          <button
            type="button"
            onClick={onBackToDiagnostic}
            className="text-xs text-inkMuted hover:text-ink font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a Diagnóstico</span>
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="px-4 py-2 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <span>Ir al Centro de Mando (Dashboard)</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {viewingNormativa && (
        <NormativaViewerModal
          item={viewingNormativa}
          onClose={() => setViewingNormativa(null)}
        />
      )}
    </section>
  );
};
