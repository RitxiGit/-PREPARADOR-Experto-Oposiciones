import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  GitBranch,
  Link2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { NormativaItem, TopicItem, TribunalConfig } from '../types';
import { computeStudyPacePlan } from '../utils/probability';
import { SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';
import {
  buildRecommendedSynergySelection,
  classifyTopicMacroBlock4,
  getTopicSynergyInfo,
  SYNERGY_CLUSTERS,
  type MacroBlock4,
} from '../utils/synergyEngine';
import { NormativaViewerModal } from './NormativaViewerModal';

interface ScreenPlannerProps {
  topics: TopicItem[];
  targetTopics: number;
  tribunal?: TribunalConfig;
  normativa?: NormativaItem[];
  completedMilestones: Record<string, boolean>;
  onToggleTopicSelection: (topicId: string) => void;
  onChangeTopicTanda: (topicId: string, tanda: 1 | 2 | 3 | 4) => void;
  onUpdateAulaApplication: (topicId: string, value: string) => void;
  onToggleMilestone: (key: string) => void;
  onOpenTopicWorkspace: (topicId: string) => void;
  onBackToDiagnostic: () => void;
  onGoToDashboard: () => void;
  onAddCustomTopic: (
    number: string,
    title: string,
    block: string,
    tanda: 1 | 2 | 3 | 4,
    isNavarra: boolean
  ) => void;
  onApplySynergySelection?: () => void;
}

type MacroArea = 'Geografía' | 'Historia' | 'Historia del Arte';

function normalizeSearchText(value: string): string {
  return value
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
  onChangeTopicTanda,
  onUpdateAulaApplication,
  onToggleMilestone,
  onOpenTopicWorkspace,
  onBackToDiagnostic,
  onGoToDashboard,
  onAddCustomTopic,
  onApplySynergySelection,
}) => {
  const [filterMode, setFilterMode] = useState<
    'all' | 'geografia' | 'historia' | 'arte' | 'synergy' | 'navarra'
  >('all');
  const [selectedClusterFilter, setSelectedClusterFilter] = useState<string | null>(null);
  const [showSynergyGuide, setShowSynergyGuide] = useState(true);
  const [synergyNotice, setSynergyNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllCards, setShowAllCards] = useState(true);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [matrixScope, setMatrixScope] = useState<'all' | 'selected'>('selected');
  const [viewingNormativa, setViewingNormativa] = useState<NormativaItem | null>(null);

  const [showNewTopicForm, setShowNewTopicForm] = useState(false);
  const [newNum, setNewNum] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newBlock, setNewBlock] = useState('Geografía Física y Medio Ambiente');
  const [newTanda, setNewTanda] = useState<1 | 2 | 3 | 4>(2);
  const [newIsNavarra, setNewIsNavarra] = useState(false);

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

  const areaCounts = useMemo(() => {
    let geo = 0;
    let hist = 0;
    let arte = 0;
    for (const t of topics) {
      const a = classifyMacroArea(t);
      if (a === 'Geografía') geo += 1;
      else if (a === 'Historia del Arte') arte += 1;
      else hist += 1;
    }
    return { geo, hist, arte };
  }, [topics]);

  const synergyMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getTopicSynergyInfo>>();
    for (const t of topics) {
      map.set(t.id, getTopicSynergyInfo(t, topics));
    }
    return map;
  }, [topics]);

  const currentSelectionDiagnostics = useMemo(() => {
    const blockCounts: Record<MacroBlock4, number> = {
      Geografía: 0,
      Historia: 0,
      'Historia del Arte': 0,
      'Mundo Actual': 0,
    };
    let connectedSelectedCount = 0;

    for (const t of selectedTopics) {
      blockCounts[classifyTopicMacroBlock4(t)] += 1;
      const syn = synergyMap.get(t.id);
      if (syn && syn.connectedTopics.some((c) => c.selected)) {
        connectedSelectedCount += 1;
      }
    }

    const emptyBlocks = (Object.keys(blockCounts) as MacroBlock4[]).filter(
      (b) => blockCounts[b] === 0 && topics.some((t) => classifyTopicMacroBlock4(t) === b)
    );

    return {
      blockCounts,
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
    return topics.filter((t) => {
      const area = classifyMacroArea(t);
      const syn = synergyMap.get(t.id);
      if (selectedClusterFilter && syn?.clusterId !== selectedClusterFilter) return false;
      if (filterMode === 'geografia' && area !== 'Geografía') return false;
      if (filterMode === 'historia' && area !== 'Historia') return false;
      if (filterMode === 'arte' && area !== 'Historia del Arte') return false;
      if (filterMode === 'synergy' && !(syn?.isSynergy2x1 || t.synergyLabel === 'Sinergia 2x1')) {
        return false;
      }
      if (filterMode === 'navarra' && !t.isNavarraSpecific) return false;
      if (!q) return true;
      const bodyText = stripHtmlToPlainText(t.body || t.jsonContent || '');
      const jsonText = stripHtmlToPlainText(t.jsonContent || '');
      return (
        normalizeSearchText(t.number).includes(q) ||
        normalizeSearchText(`tema ${t.number}`).includes(q) ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.block).includes(q) ||
        normalizeSearchText(syn?.clusterName || '').includes(q) ||
        normalizeSearchText(bodyText).includes(q) ||
        normalizeSearchText(jsonText).includes(q)
      );
    });
  }, [topics, filterMode, selectedClusterFilter, searchQuery, synergyMap]);

  const displayedCards = showAllCards ? filteredCards : filteredCards.slice(0, 6);

  const matrixTopics = useMemo(() => {
    const base = matrixScope === 'selected' ? selectedTopics : topics;
    const q = normalizeSearchText(searchQuery.trim());
    return base.filter((t) => {
      const area = classifyMacroArea(t);
      if (filterMode === 'geografia' && area !== 'Geografía') return false;
      if (filterMode === 'historia' && area !== 'Historia') return false;
      if (filterMode === 'arte' && area !== 'Historia del Arte') return false;
      if (filterMode === 'synergy' && t.synergyLabel !== 'Sinergia 2x1') return false;
      if (filterMode === 'navarra' && !t.isNavarraSpecific) return false;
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
  }, [matrixScope, selectedTopics, topics, filterMode, searchQuery]);

  const toggleExpandCard = (topicId: string) => {
    setExpandedCards((prev) => ({
      ...prev,
      [topicId]: !prev[topicId],
    }));
  };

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

  const handleCreateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNum.trim() || !newTitle.trim()) return;
    onAddCustomTopic(newNum.trim(), newTitle.trim(), newBlock.trim(), newTanda, newIsNavarra);
    setNewNum('');
    setNewTitle('');
    setShowNewTopicForm(false);
  };

  return (
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono font-bold text-slateBlue bg-slateBlueLight px-2 py-0.5 rounded">
              FASE 2
            </span>
            <h1 className="text-lg font-bold text-ink">
              Planificador Estratégico y Sinergias "2x1"
            </h1>
          </div>
          <p className="text-xs text-inkMuted mt-0.5">
            Gestiona los {topics.length} temas cargados del temario de Geografía e Historia: haz clic en cada tarjeta para desplegar su contenido completo y vincúlalo con la normativa de Navarra.
          </p>
        </div>
        <div className="shrink-0">
          <span
            className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-full border whitespace-nowrap ${
              selectedTopics.length >= targetTopics
                ? 'bg-salviaLight text-salvia border-salvia/30'
                : 'bg-amberLight text-amberAlert border-amberAlert/30'
            }`}
          >
            {selectedTopics.length} / {targetTopics} temas asignados
          </span>
        </div>
      </div>

      {/* Resumen Adaptativo de Ritmo según Horas Semanales y Días Disponibles */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-ink flex-wrap">
            <CalendarClock className="w-4 h-4 text-slateBlue shrink-0" />
            <span>
              Con{' '}
              <strong className="font-mono text-slateBlue">
                {pacePlan.weeklyStudyHours} h/semana
              </strong>{' '}
              y{' '}
              <strong className="font-mono text-ink">
                {pacePlan.daysUntilExam} días disponibles
              </strong>{' '}
              ({pacePlan.totalWeeks} sem.): ritmo sugerido de{' '}
              <strong className="font-mono text-salvia">
                {pacePlan.topicsPerWeek.toString().replace('.', ',')} temas nuevos/semana
              </strong>{' '}
              + repasos espaciados
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0 text-[11px]">
            <span className="font-mono text-inkMuted inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slateBlue" />
              {pacePlan.totalAvailableHours} h totales · {pacePlan.hoursPerTargetTopic} h/tema
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border font-bold text-[10px] uppercase tracking-wider ${viabilityBadgeCls}`}
            >
              {pacePlan.viability}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          {pacePlan.tandas.map((ts, idx) => (
            <div
              key={ts.tandaNum}
              className="rounded-lg bg-paper border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="font-bold text-ink block">
                  Tanda {ts.tandaNum} ({tandaStats[idx].count} t.)
                </span>
                <span className="text-[10px] font-mono text-inkMuted">
                  Sem. {ts.startWeek}–{ts.endWeek} ({ts.weeksDuration} sem.)
                </span>
              </div>
              <span className="font-mono font-bold text-slateBlue text-[10px] bg-slateBlueLight px-1.5 py-0.5 rounded whitespace-nowrap">
                {ts.topicsPerWeek.toString().replace('.', ',')} t/sem
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Explicación de Conexiones entre Temas y Por qué esta Selección (Sinergia 2x1) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <GitBranch className="w-4 h-4 text-salvia shrink-0" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                ¿Por qué hacemos esta selección y cómo conectan los temas?
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-salviaLight text-salvia border border-salvia/30">
                {currentSelectionDiagnostics.connectedSelectedCount}/{selectedTopics.length} selecc. en cadena 2x1
              </span>
            </div>
            <p className="text-[11px] text-inkMuted mt-0.5">
              La selección no es aleatoria ni correlativa: combina cobertura de los 4 bloques ante el sorteo de 5 bolas con familias de temas que comparten causa histórica, marco espacial y cierre normativo en Navarra.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSynergyGuide((v) => !v)}
            className="text-[11px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1 self-start sm:self-center shrink-0 cursor-pointer"
          >
            <span>{showSynergyGuide ? 'Ocultar mapa de sinergias' : 'Ver mapa de sinergias'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                showSynergyGuide ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {showSynergyGuide && (
          <div className="space-y-3 pt-1">
            {/* 3 criterios estratégicos */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded-lg bg-paper border border-slate-200 p-2.5 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slateBlue">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>1. Escudo en los 4 bloques</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Reparte tu meta de <strong>{targetTopics} temas</strong> proporcionalmente entre Geografía, Historia, H.ª del Arte y Mundo Actual para que ninguna extracción de 5 bolas te deje sin opción en un área.
                </p>
              </div>
              <div className="rounded-lg bg-paper border border-slate-200 p-2.5 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-salvia">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>2. Cadenas &ldquo;Sinergia 2x1&rdquo;</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Agrupa temas encadenados (ej. Relieve T04 → Clima T05 → Ríos T06) donde estudiar el primero cubre gran parte de la Introducción, datos territoriales y Situación de Aprendizaje de los vecinos.
                </p>
              </div>
              <div className="rounded-lg bg-paper border border-slate-200 p-2.5 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>3. Clave Navarra + Trabajo previo</span>
                </div>
                <p className="text-inkMuted leading-snug">
                  Prioriza temas con alto valor diferencial ante tribunal navarro (T04, T05, T14, T25, T35, T36, T68, T72) y conserva los que ya tienes listos o en borrador.
                </p>
              </div>
            </div>

            {/* Diagnóstico de selección actual + botón Aplicar selección recomendada */}
            <div className="rounded-lg border border-slateBlue/25 bg-slateBlueLight/25 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-ink flex items-center gap-1.5 flex-wrap">
                  <span>Reparto actual de tus {selectedTopics.length} temas seleccionados:</span>
                  {(['Geografía', 'Historia', 'Historia del Arte', 'Mundo Actual'] as MacroBlock4[]).map(
                    (blockName) => {
                      const count = currentSelectionDiagnostics.blockCounts[blockName];
                      const recCount = recommendedPreview.blockCounts[blockName];
                      return (
                        <span
                          key={blockName}
                          className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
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
                    Aviso estratégico: actualmente tienes 0 temas seleccionados en{' '}
                    <strong>{currentSelectionDiagnostics.emptyBlocks.join(', ')}</strong>. Puedes equilibrar tu meta aplicando la selección por sinergias.
                  </p>
                ) : (
                  <p className="text-[11px] text-inkMuted">
                    Tienes cobertura en los 4 bloques del temario. Puedes ajustar individualmente abajo o recalcular la selección óptima para {targetTopics} temas.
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
                    window.setTimeout(() => setSynergyNotice(null), 6000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-salvia hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Aplicar selección por sinergias ({targetTopics} temas)</span>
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
                  7 Familias de Conexión entre Temas (haz clic en una familia para filtrar sus tarjetas)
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
                      className={`text-left rounded-lg p-2.5 border transition-all cursor-pointer space-y-1 ${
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

      {/* Tarjetas Acordeón de Temas */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
              Bloques temáticos con potencial sinergia ({filteredCards.length} de {topics.length} temas)
            </h2>
            <p className="text-[11px] text-inkMuted mt-0.5">
              Haz clic en cualquier tarjeta para desplegar y leer su contenido completo; usa los controles inferiores para seleccionarlo o asignar tanda.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-slateBlue text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Todos ({topics.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('geografia')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'geografia'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Geografía ({areaCounts.geo})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('historia')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'historia'
                  ? 'bg-slateBlue text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Historia ({areaCounts.hist})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('arte')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'arte'
                  ? 'bg-amber-700 text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              H.ª del Arte ({areaCounts.arte})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('synergy')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'synergy'
                  ? 'bg-salvia text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Sinergia 2x1
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('navarra')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'navarra'
                  ? 'bg-slateBlue text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Clave Navarra
            </button>
            <button
              type="button"
              onClick={() => setShowNewTopicForm((v) => !v)}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-paper border border-slate-300 text-ink hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Añadir tema</span>
            </button>
          </div>
        </div>

        {/* Buscador rápido en tiempo real de los 72 temas */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en tiempo real por n.º de tema, palabras del título, bloque o contenido desplegable..."
              aria-label="Buscar temas en el Planificador"
              className="w-full text-xs bg-paper border border-slate-200 rounded-lg pl-8 pr-8 py-2 text-ink placeholder:text-inkLight focus:outline-none focus:border-slateBlue"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-inkMuted hover:text-ink hover:bg-slate-200/70"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {searchQuery && (
            <span className="text-[11px] font-mono text-slateBlue bg-slateBlueLight px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0">
              {filteredCards.length} {filteredCards.length === 1 ? 'resultado' : 'resultados'}
            </span>
          )}
        </div>

        {showNewTopicForm && (
          <form
            onSubmit={handleCreateTopic}
            className="p-3 rounded-lg bg-paper border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">N.º Tema</label>
              <input
                type="text"
                placeholder="Ej: 18"
                value={newNum}
                onChange={(e) => setNewNum(e.target.value)}
                className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2 py-1.5"
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">Título Oficial</label>
              <input
                type="text"
                placeholder="Título del tema..."
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5"
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">Bloque</label>
              <input
                type="text"
                value={newBlock}
                onChange={(e) => setNewBlock(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <select
                value={newTanda}
                onChange={(e) => setNewTanda(Number(e.target.value) as 1 | 2 | 3 | 4)}
                className="text-xs font-mono bg-white border border-slate-300 rounded-md px-2 py-1.5"
              >
                <option value={1}>Tanda 1</option>
                <option value={2}>Tanda 2</option>
                <option value={3}>Tanda 3</option>
                <option value={4}>Tanda 4</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] text-ink whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={newIsNavarra}
                  onChange={(e) => setNewIsNavarra(e.target.checked)}
                  className="accent-slateBlue"
                />
                <span>Foral</span>
              </label>
              <button
                type="submit"
                className="px-3 py-1.5 bg-slateBlue text-white rounded-md text-xs font-semibold hover:bg-blue-900 whitespace-nowrap"
              >
                Crear
              </button>
            </div>
          </form>
        )}

        {displayedCards.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-paper space-y-2">
            <p className="text-xs font-semibold text-ink">
              No se encontraron temas que coincidan con &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterMode('all');
                setSelectedClusterFilter(null);
              }}
              className="text-xs font-semibold text-slateBlue hover:underline"
            >
              Mostrar todos los {topics.length} temas
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 items-start">
          {displayedCards.map((topic) => {
            const syn = synergyMap.get(topic.id) ?? getTopicSynergyInfo(topic, topics);
            const isSynergy = (syn.isSynergy2x1 || topic.synergyLabel === 'Sinergia 2x1') && topic.selected;
            const isExpanded = Boolean(expandedCards[topic.id]);
            const fullContent =
              (stripHtmlToPlainText(topic.body).trim()
                ? topic.body
                : topic.jsonContent
              )?.trim() || 'Sin contenido cargado para este tema.';

            return (
              <div
                key={topic.id}
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onClick={() => toggleExpandCard(topic.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleExpandCard(topic.id);
                  }
                }}
                className={`rounded-lg px-2.5 py-2 transition-all duration-200 flex flex-col justify-between cursor-pointer select-text focus-visible:outline-2 focus-visible:outline-slateBlue ${
                  topic.selected
                    ? isSynergy
                      ? 'border-2 border-salvia bg-salviaLight/10 hover:bg-salviaLight/20'
                      : 'border border-slateBlue/40 bg-paper hover:bg-slateBlueLight/15'
                    : 'border border-slate-200 bg-white opacity-85 hover:opacity-100 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-0.5">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[11px] font-black text-slateBlue">
                        TEMA {topic.number}
                      </span>
                      <ChevronDown
                        className={`w-3 h-3 text-slateBlue transition-transform duration-300 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>

                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {syn.isSynergy2x1 || topic.synergyLabel === 'Sinergia 2x1' ? (
                        <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-600 text-white whitespace-nowrap">
                          Sinergia 2x1
                        </span>
                      ) : topic.isNavarraSpecific ? (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slateBlueLight text-slateBlue whitespace-nowrap">
                          Navarra Específico
                        </span>
                      ) : (
                        <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-paperDark text-inkMuted max-w-[140px] truncate">
                          {topic.block}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold text-ink leading-tight">{topic.title}</p>
                  {syn.connectedTopics.length > 0 && (
                    <p className="text-[10px] text-salvia font-medium mt-0.5 leading-tight flex items-center gap-1 truncate">
                      <Link2 className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">
                        Conecta con {syn.connectedTopics.slice(0, 2).map((c) => `T${c.number}`).join(', ')} · {syn.shortTag}
                      </span>
                    </p>
                  )}
                  <p className="text-[10px] text-inkMuted mt-0.5 leading-tight flex items-center gap-1">
                    <BookOpen className="w-2.5 h-2.5 text-slateBlue/75 shrink-0" />
                    <span>
                      {isExpanded ? 'Clic para contraer' : 'Clic para desplegar contenido y conexión'}
                    </span>
                  </p>
                </div>

                {/* Acordeón suave con la explicación de conexión 2x1 + contenido completo */}
                <div
                  className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-in-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0 mt-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2.5 shadow-xs cursor-auto"
                    >
                      {/* Explicación de sinergia y por qué elegir este tema */}
                      <div className="rounded-md bg-salviaLight/35 border border-salvia/25 p-2 space-y-1 text-[10.5px]">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-salvia flex items-center gap-1">
                            <GitBranch className="w-3 h-3 shrink-0" />
                            <span>Familia: {syn.clusterName}</span>
                          </span>
                        </div>
                        <p className="text-ink leading-snug">
                          <strong>Por qué elegirlo:</strong> {syn.selectionReason}
                        </p>
                        <p className="text-inkMuted leading-snug">
                          <strong className="text-ink">Conexión entre temas:</strong> {syn.whyConnected}
                        </p>
                        <p className="text-inkMuted leading-snug">
                          <strong className="text-ink">Qué reutilizas (Cajas 1 y 3):</strong> {syn.reusableAnchor}
                        </p>
                        {syn.connectedTopics.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-1">
                            <span className="text-[10px] font-semibold text-inkMuted mr-0.5">
                              Parejas enlazadas:
                            </span>
                            {syn.connectedTopics.map((partner) => (
                              <button
                                key={partner.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleTopicSelection(partner.id);
                                }}
                                title={`${partner.title} — clic para ${partner.selected ? 'quitar de' : 'añadir a'} tu selección`}
                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                                  partner.selected
                                    ? 'bg-salvia text-white border-salvia font-bold'
                                    : 'bg-white text-slateBlue border-slateBlue/30 hover:bg-slateBlueLight'
                                }`}
                              >
                                {partner.selected ? '✓ ' : '+ '}T{partner.number}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slateBlue">
                          Contenido del Tema {topic.number} ({topic.block})
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTopicWorkspace(topic.id);
                          }}
                          className="text-[10px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <span>Abrir en Espacio Tema</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      <div className="text-xs font-serif leading-relaxed text-ink">
                        <SafeRichTextView value={fullContent} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 flex items-center justify-between text-[10px] gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTopicSelection(topic.id);
                    }}
                    className={`font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                      topic.selected ? 'text-salvia' : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    {topic.selected ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Seleccionado</span>
                      </>
                    ) : (
                      <span>+ Seleccionar</span>
                    )}
                  </button>

                  <select
                    value={topic.tanda}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      e.stopPropagation();
                      onChangeTopicTanda(topic.id, Number(e.target.value) as 1 | 2 | 3 | 4);
                    }}
                    aria-label={`Tanda del tema ${topic.number}`}
                    className="font-mono text-[10px] text-inkMuted bg-transparent border border-slate-200 rounded px-1 py-0.5 focus:outline-none focus:border-slateBlue"
                  >
                    <option value={1}>Tanda 1</option>
                    <option value={2}>Tanda 2</option>
                    <option value={3}>Tanda 3</option>
                    <option value={4}>Tanda 4</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
        )}

        {filteredCards.length > 6 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllCards((v) => !v)}
              className="text-xs font-semibold text-slateBlue hover:underline"
            >
              {showAllCards
                ? 'Mostrar vista compacta (6 temas)'
                : `Ver los ${filteredCards.length} temas disponibles`}
            </button>
          </div>
        )}
      </div>

      {/* Tabla Matriz de Conexión: Temario ↔ Normativa Foral */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
              Matriz de Conexión: Temario ↔ Normativa Foral ({matrixTopics.length} temas)
            </h3>
            <p className="text-[11px] text-inkMuted mt-0.5">
              Haz clic en cualquier tema para abrir su editor en Espacio Tema. Normativa foral vinculada a Geografía, Historia e Historia del Arte.
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] shrink-0">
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
        </div>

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
              Bloques de Geografía ({areaCounts.geo} temas)
            </span>
            <span className="text-emerald-800/90">
              DF 67/2022 (Territorio y sostenibilidad) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
          <div className="rounded-lg border border-slateBlue/25 bg-slateBlueLight/45 p-2.5">
            <span className="font-bold text-slateBlue block">
              Bloques de Historia ({areaCounts.hist} temas)
            </span>
            <span className="text-slateBlue/90">
              DF 67/2022 (Pensamiento histórico y fueros) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
            <span className="font-bold text-amber-900 block">
              Bloque Historia del Arte ({areaCounts.arte} temas)
            </span>
            <span className="text-amber-900/90">
              DF 67/2022 (Expresión cultural y patrimonio) · OF 64/2022 · DF 72/2021 (DUA)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto custom-scroll border border-slate-200 rounded-lg">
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
                const done = Boolean(completedMilestones[m.key]);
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
