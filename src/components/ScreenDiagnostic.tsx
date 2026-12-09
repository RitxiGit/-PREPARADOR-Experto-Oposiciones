import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { NormativaViewerModal } from './NormativaViewerModal';
import { SPECIALTIES } from '../data/initialData';
import type { NormativaItem, TopicItem, TribunalConfig } from '../types';
import {
  buildProbabilityCurveRows,
  calculateAtLeastOneProbability,
  computeStudyPacePlan,
  computeSweetSpot,
} from '../utils/probability';
import { deletePdfBlob, getPdfBlob, savePdfBlob } from '../utils/pdfStorage';
import {
  extractSyllabusFromUploadedFile,
  parseTopicsJsonFile,
  type ExtractedSyllabusTopic,
} from '../utils/syllabusParser';
import { InfoButton } from './InfoButton';

interface ScreenDiagnosticProps {
  tribunal: TribunalConfig;
  normativa: NormativaItem[];
  topics: TopicItem[];
  reviewSessionsCount: number;
  streakDays: number;
  onUpdateTribunal: (patch: Partial<TribunalConfig>) => void;
  onApplyExtractedSyllabus?: (
    extracted: ExtractedSyllabusTopic[],
    fileName: string,
    sizeLabel: string
  ) => void;
  onLoadTopicsFromJson?: (
    topics: TopicItem[],
    fileName: string,
    sizeLabel: string
  ) => void;
  onSyncStoredJson?: () => Promise<number>;
  onUploadLegislationFiles?: (files: File[]) => Promise<void>;
  onDeleteNormativa?: (id: string) => void;
  onToggleNormativa: (id: string) => void;
  onResetWorkspace?: () => void;
  onNextScreen: () => void;
  onGoToDashboard: () => void;
}

export const ScreenDiagnostic: React.FC<ScreenDiagnosticProps> = ({
  tribunal,
  normativa,
  topics,
  reviewSessionsCount,
  streakDays,
  onUpdateTribunal,
  onApplyExtractedSyllabus,
  onLoadTopicsFromJson,
  onSyncStoredJson,
  onUploadLegislationFiles,
  onDeleteNormativa,
  onToggleNormativa,
  onResetWorkspace,
  onNextScreen,
  onGoToDashboard,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const legislationInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [extractingGuide, setExtractingGuide] = useState(false);
  const [syncingJson, setSyncingJson] = useState(false);
  const [uploadingLegislation, setUploadingLegislation] = useState(false);
  const [lastExtractedTopics, setLastExtractedTopics] = useState<ExtractedSyllabusTopic[]>([]);
  const [diagNotice, setDiagNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!diagNotice) return;
    const timer = window.setTimeout(() => setDiagNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [diagNotice]);

  useEffect(() => {
    if (!confirmReset) return;
    const timer = window.setTimeout(() => setConfirmReset(false), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmReset]);

  const activeSpecialtyObj =
    SPECIALTIES.find((s) => s.id === tribunal.specialty) ?? SPECIALTIES[0];

  const sweetSpot = computeSweetSpot(tribunal.totalTopics, tribunal.ballsDrawn);
  const currentTargetProb = calculateAtLeastOneProbability(
    tribunal.totalTopics,
    tribunal.targetTopics,
    tribunal.ballsDrawn
  );
  const curveRows = buildProbabilityCurveRows(
    tribunal.totalTopics,
    tribunal.ballsDrawn,
    tribunal.targetTopics
  );

  const pacePlan = computeStudyPacePlan({
    daysUntilExam: tribunal.daysUntilExam,
    weeklyStudyHours: tribunal.weeklyStudyHours,
    targetTopics: tribunal.targetTopics,
  });

  const viabilityBadgeCls =
    pacePlan.viability === 'Óptimo'
      ? 'bg-salviaLight text-salvia border-salvia/30'
      : pacePlan.viability === 'Ajustado'
        ? 'bg-amberLight text-amberAlert border-amberAlert/35'
        : 'bg-red-100 text-red-700 border-red-300';

  const verifiedCount = normativa.filter((item) => item.verified).length;
  const uploadedCount = normativa.filter((item) => Boolean(item.isUploaded || item.fileId)).length;

  const [viewingNormativa, setViewingNormativa] = useState<NormativaItem | null>(null);

  const progressStats = useMemo(() => {
    const selected = topics.filter((t) => t.selected);
    const ready = selected.filter((t) => t.status === 'ready');
    const drafting = selected.filter((t) => t.status === 'drafting');
    const blocksCount = new Set(selected.map((t) => t.block).filter(Boolean)).size;
    const totalBlocksCount = new Set(topics.map((t) => t.block).filter(Boolean)).size;
    const goalPct =
      tribunal.targetTopics > 0
        ? Math.min(100, Math.round((ready.length / tribunal.targetTopics) * 100))
        : 0;
    const actualProb = calculateAtLeastOneProbability(
      tribunal.totalTopics,
      ready.length,
      tribunal.ballsDrawn
    );
    return {
      selectedCount: selected.length,
      readyCount: ready.length,
      draftingCount: drafting.length,
      blocksCount,
      totalBlocksCount,
      goalPct,
      actualProb,
    };
  }, [topics, tribunal.targetTopics, tribunal.totalTopics, tribunal.ballsDrawn]);

  const handleProcessFile = async (file: File) => {
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    setExtractingGuide(true);
    try {
      await savePdfBlob('master-guide', file, file.name, 'master-guide');
      const isJson = file.type === 'application/json' || file.name.toLowerCase().endsWith('.json');
      if (isJson) {
        const jsonText = await file.text();
        const parsedTopics = parseTopicsJsonFile(jsonText, file.name, 'Decreto Foral 67/2022');
        if (parsedTopics && parsedTopics.length > 0) {
          setLastExtractedTopics(
            parsedTopics.map((t) => ({
              number: t.number,
              title: t.title,
              block: t.block,
            }))
          );
          const developedCount = parsedTopics.filter(
            (t) => t.status === 'ready' && (t.intro || t.body || t.conclusion)
          ).length;
          if (onLoadTopicsFromJson) {
            onLoadTopicsFromJson(parsedTopics, file.name, sizeLabel);
          }
          setDiagNotice(
            developedCount > 0
              ? `¡Cargados ${parsedTopics.length} temas desde "${file.name}" (${developedCount} con esquema distribuido en Cajas 1, 2 y 3)!`
              : `¡Cargados ${parsedTopics.length} temas con su título y contenido desde "${file.name}" en toda la aplicación!`
          );
          setExtractingGuide(false);
          return;
        }
      }

      const result = await extractSyllabusFromUploadedFile(file, tribunal.specialty);

      setLastExtractedTopics(result.topics);

      const epigraphs =
        result.epigraphs.length > 0
          ? result.epigraphs
          : [
              `Temario detectado: "${file.name.replace(/\.[^.]+$/, '')}"`,
              `Alineación automática con ${tribunal.totalTopics} temas oficiales y normativa CFN`,
            ];

      if (result.topics.length > 0 && onApplyExtractedSyllabus) {
        onApplyExtractedSyllabus(result.topics, file.name, sizeLabel);
        setDiagNotice(
          `Se extrajeron y cargaron ${result.topics.length} títulos de temas desde "${file.name}" en el Planificador y Dashboard.`
        );
      } else {
        onUpdateTribunal({
          uploadedGuideName: file.name,
          uploadedGuideSize: sizeLabel,
          extractedEpigraphs: epigraphs,
          extractedTopicsCount: result.topics.length || undefined,
        });
        setDiagNotice(
          `Archivo "${file.name}" guardado en este navegador. Si el PDF es escaneado o sin índice numerado, se mantienen los títulos oficiales actuales.`
        );
      }
    } catch {
      setDiagNotice(`No se pudo procesar "${file.name}". Revisa que sea un PDF, TXT o JSON válido.`);
    } finally {
      setExtractingGuide(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleProcessFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleProcessFile(file);
    }
  };

  const handleLegislationFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !onUploadLegislationFiles) return;
    const files = Array.from(fileList);
    e.target.value = '';
    setUploadingLegislation(true);
    try {
      await onUploadLegislationFiles(files);
      setDiagNotice(
        `${files.length} ${files.length === 1 ? 'norma subida' : 'normas subidas'} y activada${files.length === 1 ? '' : 's'} para ${activeSpecialtyObj.shortLabel}.`
      );
    } catch {
      setDiagNotice('Error al subir el documento de legislación.');
    } finally {
      setUploadingLegislation(false);
    }
  };

  const handleDownloadNormativa = async (item: NormativaItem) => {
    if (!item.fileId) return;
    try {
      const blob = await getPdfBlob(item.fileId);
      if (!blob) {
        setDiagNotice(`No se encontró el archivo "${item.fileName || item.title}" en el almacenamiento.`);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName || `${item.code}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDiagNotice(`Archivo "${item.fileName || item.title}" descargado correctamente.`);
    } catch {
      setDiagNotice('Error al descargar el documento normativo.');
    }
  };

  return (
    <section className="space-y-3">
      <div className="border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-mono font-bold text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded">
            FASE 1
          </span>
          <h1 className="text-base font-bold text-ink">
            Diagnóstico Estratégico y Auditoría de Temario
          </h1>
          <InfoButton guideKey="probability" />
        </div>
        <p className="text-[11px] text-inkMuted mt-0.5">
          Analiza tus probabilidades ante el tribunal en Navarra, carga tu temario (PDF, TXT o JSON) y activa la legislación aplicable.
        </p>
      </div>

      {diagNotice && (
        <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{diagNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDiagNotice(null)}
            className="p-0.5 rounded hover:bg-white/60"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Resumen Compacto de Progreso */}
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-salvia shrink-0" />
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink">
              Progreso actual
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="text-[11px] font-semibold text-slateBlue hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>Ir al Dashboard de temas</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div className="bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted truncate">
                Temas Listos
              </span>
              <span className="font-mono tabular-nums text-sm font-black text-salvia shrink-0">
                {progressStats.readyCount}
                <span className="text-[10px] font-normal text-inkMuted">/{tribunal.targetTopics}</span>
              </span>
            </div>
            <div className="w-full bg-slate-200/70 rounded-full h-1 mt-1 overflow-hidden">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${progressStats.goalPct}%` }}
              />
            </div>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Prob. Real Hoy
              </span>
              <span className="text-[9.5px] text-inkMuted block truncate">
                {progressStats.draftingCount} en curso · {progressStats.selectedCount} sel.
              </span>
            </div>
            <span className="text-sm font-black font-mono tabular-nums text-slateBlue shrink-0">
              {progressStats.actualProb}%
            </span>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Bloques
              </span>
              <span className="text-[9.5px] text-inkMuted block truncate">
                {verifiedCount}/{normativa.length} leyes activas
              </span>
            </div>
            <span className="text-sm font-black font-mono tabular-nums text-ink shrink-0">
              {progressStats.blocksCount}/{progressStats.totalBlocksCount}
            </span>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block truncate">
                Repaso
              </span>
              <span className="text-[9.5px] text-salvia font-semibold block truncate">
                Racha: {streakDays}d
              </span>
            </div>
            <span className="text-sm font-black font-mono tabular-nums text-ink shrink-0">
              {reviewSessionsCount} ses.
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Formulario Compacto + Tiempo + Drag & Drop */}
        <div className="lg:col-span-5 bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-inkMuted">
              Parámetros del Tribunal y Tiempo
            </h2>
            <span className={`px-2 py-0.5 rounded border text-[9.5px] font-bold uppercase tracking-wider ${viabilityBadgeCls}`}>
              {pacePlan.viability} ({pacePlan.hoursPerTargetTopic} h/t)
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-xs">
            <div className="col-span-2">
              <span className="block text-[10px] font-semibold text-ink mb-0.5">
                Especialidad
              </span>
              <div className="w-full text-[11px] bg-paper border border-slate-300 rounded px-2 py-1 text-ink font-semibold truncate">
                Geografía e Historia · Navarra
              </div>
            </div>

            <div>
              <label
                htmlFor="diag-total-topics"
                className="block text-[10px] font-semibold text-ink mb-0.5"
              >
                Total Temas
              </label>
              <input
                id="diag-total-topics"
                type="number"
                min={1}
                max={120}
                value={tribunal.totalTopics}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(120, Number(e.target.value) || 72));
                  onUpdateTribunal({
                    totalTopics: val,
                    targetTopics: Math.min(tribunal.targetTopics, val),
                  });
                }}
                className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded p-1 text-center font-bold text-ink focus:outline-none focus:border-slateBlue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <div>
              <label
                htmlFor="diag-balls"
                className="block text-[10px] font-semibold text-ink mb-0.5"
              >
                Bolas Sorteo
              </label>
              <select
                id="diag-balls"
                value={tribunal.ballsDrawn}
                onChange={(e) =>
                  onUpdateTribunal({ ballsDrawn: Number(e.target.value) as 3 | 4 | 5 })
                }
                className="w-full text-[11px] font-mono bg-paper border border-slate-300 rounded p-1 text-ink focus:outline-none focus:border-slateBlue"
              >
                <option value={5}>5 bolas (≥51)</option>
                <option value={4}>4 bolas (26–50)</option>
                <option value={3}>3 bolas (≤25)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="diag-target"
                className="block text-[10px] font-semibold text-ink mb-0.5"
              >
                Meta de Temas
              </label>
              <input
                id="diag-target"
                type="number"
                min={1}
                max={tribunal.totalTopics}
                value={tribunal.targetTopics}
                onChange={(e) => {
                  const val = Math.max(
                    1,
                    Math.min(tribunal.totalTopics, Number(e.target.value) || 1)
                  );
                  onUpdateTribunal({ targetTopics: val });
                }}
                className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded p-1 text-center font-bold text-slateBlue focus:outline-none focus:border-slateBlue"
              />
            </div>
          </div>

          {/* Parámetros de Tiempo Disponibles */}
          <div className="pt-1.5 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label
                  htmlFor="diag-days-exam"
                  className="block text-[10px] font-semibold text-ink mb-0.5"
                >
                  Días examen
                </label>
                <input
                  id="diag-days-exam"
                  type="number"
                  min={7}
                  max={1095}
                  value={pacePlan.daysUntilExam}
                  onChange={(e) => {
                    const val = Math.max(7, Math.min(1095, Number(e.target.value) || 7));
                    onUpdateTribunal({ daysUntilExam: val, examTargetDate: undefined });
                  }}
                  className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded p-1 text-center font-bold text-ink focus:outline-none focus:border-slateBlue"
                />
              </div>

              <div>
                <label
                  htmlFor="diag-weekly-hours"
                  className="block text-[10px] font-semibold text-ink mb-0.5"
                >
                  Horas/sem
                </label>
                <input
                  id="diag-weekly-hours"
                  type="number"
                  min={1}
                  max={80}
                  value={pacePlan.weeklyStudyHours}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(80, Number(e.target.value) || 1));
                    onUpdateTribunal({ weeklyStudyHours: val });
                  }}
                  className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded p-1 text-center font-bold text-slateBlue focus:outline-none focus:border-slateBlue"
                />
              </div>

              <div>
                <label
                  htmlFor="diag-exam-date"
                  className="block text-[10px] font-semibold text-ink mb-0.5 truncate"
                >
                  Fecha obj.
                </label>
                <input
                  id="diag-exam-date"
                  type="date"
                  value={tribunal.examTargetDate ?? ''}
                  onChange={(e) => {
                    const dateStr = e.target.value;
                    if (!dateStr) {
                      onUpdateTribunal({ examTargetDate: undefined });
                      return;
                    }
                    const targetMs = new Date(`${dateStr}T00:00:00`).getTime();
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const diffDays = Math.max(
                      7,
                      Math.min(1095, Math.ceil((targetMs - today.getTime()) / 86400000))
                    );
                    onUpdateTribunal({
                      examTargetDate: dateStr,
                      daysUntilExam: Number.isFinite(diffDays) ? diffDays : pacePlan.daysUntilExam,
                    });
                  }}
                  className="w-full text-[10px] font-mono bg-paper border border-slate-300 rounded p-1 text-ink focus:outline-none focus:border-slateBlue"
                />
              </div>
            </div>

            <div className="rounded border border-slate-200 bg-paper p-1.5 flex items-center justify-between gap-2 text-[10px] font-mono">
              <span className="text-ink">
                <strong>{pacePlan.totalAvailableHours}h</strong> tot. ({pacePlan.totalWeeks} sem.)
              </span>
              <span className="text-inkMuted truncate">
                {pacePlan.viabilityDetail}
              </span>
            </div>
          </div>

          {/* Drag and Drop PDF Temario */}
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <div className="flex items-center gap-1.5">
                <span className="block text-[11px] font-semibold text-ink">
                  Cargar Guía / Temario (PDF, TXT o JSON)
                </span>
                <InfoButton guideKey="pdfOfficial" />
              </div>
              {tribunal.uploadedGuideName && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[10px] font-semibold text-slateBlue hover:underline whitespace-nowrap"
                >
                  Cambiar archivo
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {extractingGuide ? (
              <div className="border-2 border-dashed border-slateBlue/50 bg-slateBlueLight/25 rounded-lg p-4 text-center space-y-1.5">
                <Loader2 className="w-5 h-5 mx-auto text-slateBlue animate-spin" />
                <p className="text-xs font-semibold text-slateBlue">
                  Extrayendo títulos y bloques del temario...
                </p>
                <p className="text-[10px] text-inkMuted">
                  Los títulos detectados se cargarán automáticamente en el Planificador y Dashboard.
                </p>
              </div>
            ) : !tribunal.uploadedGuideName ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-3.5 text-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-slateBlue ${
                  isDragging
                    ? 'border-slateBlue bg-slateBlueLight/40'
                    : 'border-slate-300 hover:border-slateBlue bg-paper'
                }`}
              >
                <Upload className="w-6 h-6 mx-auto text-slateBlue/75 mb-1" />
                <p className="text-xs font-medium text-ink">
                  Arrastra tu PDF, TXT o JSON o{' '}
                  <span className="text-slateBlue underline font-semibold">explora</span>
                </p>
                <p className="text-[10px] text-inkMuted mt-0.5">
                  Extrae los títulos de los temas y los carga en toda la app
                </p>
              </div>
            ) : (
              <div className="border border-salvia/30 bg-salviaLight/25 rounded-lg p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="w-4 h-4 text-salvia shrink-0" />
                    <span className="text-xs font-semibold text-ink truncate">
                      {tribunal.uploadedGuideName}
                    </span>
                    <span className="text-[10px] font-mono text-inkMuted shrink-0">
                      ({tribunal.uploadedGuideSize})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void deletePdfBlob('master-guide');
                      setLastExtractedTopics([]);
                      onUpdateTribunal({
                        uploadedGuideName: null,
                        uploadedGuideSize: null,
                        extractedEpigraphs: [],
                        extractedTopicsCount: undefined,
                      });
                    }}
                    className="p-1 rounded hover:bg-white text-inkMuted hover:text-ink"
                    aria-label="Eliminar archivo cargado"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {Array.isArray(tribunal.extractedEpigraphs) && tribunal.extractedEpigraphs.length > 0 && (
                  <ul className="text-[10px] text-inkMuted space-y-0.5 pl-1 font-mono">
                    {tribunal.extractedEpigraphs.map((ep, idx) => (
                      <li key={idx} className="truncate">
                        • {ep}
                      </li>
                    ))}
                  </ul>
                )}

                {tribunal.uploadedGuideName.toLowerCase().endsWith('.json') && onSyncStoredJson && (
                  <div className="pt-1.5 border-t border-salvia/20 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-salvia font-semibold">
                      {topics.filter((t) => t.status === 'ready' && (t.intro || t.body || t.conclusion)).length}{' '}
                      temas con esquema en Cajas 1–3
                    </span>
                    <button
                      type="button"
                      disabled={syncingJson}
                      onClick={async () => {
                        setSyncingJson(true);
                        try {
                          const syncedCount = await onSyncStoredJson();
                          if (syncedCount > 0) {
                            setDiagNotice(
                              `Cajas 1, 2 y 3 sincronizadas en ${syncedCount} temas desarrollados desde "${tribunal.uploadedGuideName}".`
                            );
                          } else {
                            setDiagNotice(
                              `No se encontró contenido de esquema nuevo en "${tribunal.uploadedGuideName}".`
                            );
                          }
                        } finally {
                          setSyncingJson(false);
                        }
                      }}
                      className="text-[10px] font-semibold text-slateBlue bg-white hover:bg-slateBlueLight border border-slateBlue/30 px-2 py-1 rounded inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {syncingJson ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Sincronizar Cajas 1–3 desde JSON</span>
                    </button>
                  </div>
                )}

                {lastExtractedTopics.length > 0 && (
                  <div className="pt-1.5 border-t border-salvia/20 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-salvia uppercase tracking-wider">
                        {lastExtractedTopics.length} títulos extraídos del temario
                      </span>
                      {onApplyExtractedSyllabus && tribunal.uploadedGuideName && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyExtractedSyllabus(
                              lastExtractedTopics,
                              tribunal.uploadedGuideName || 'Temario.pdf',
                              tribunal.uploadedGuideSize || '1 MB'
                            );
                            setDiagNotice(
                              `${lastExtractedTopics.length} títulos recargados en el Planificador y Dashboard.`
                            );
                          }}
                          className="text-[10px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Recargar títulos</span>
                        </button>
                      )}
                    </div>
                    <div className="max-h-28 overflow-y-auto custom-scroll bg-white/80 rounded border border-salvia/20 p-1.5 space-y-0.5 text-[10px] font-mono text-ink">
                      {lastExtractedTopics.map((t) => (
                        <div key={t.number} className="truncate">
                          <span className="font-bold text-slateBlue">T{t.number}.</span> {t.title}{' '}
                          <span className="text-inkMuted">({t.block})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Panel de Resultados, Curva de Probabilidades y Legislación debajo */}
        <div className="lg:col-span-7 space-y-2.5">
          {/* Tarjeta Compacta "Punto Dulce" */}
          <div className="bg-gradient-to-br from-slateBlueLight to-emerald-50/60 px-3 py-2 rounded-xl border border-slateBlue/20 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-bold text-ink">
                    Punto Dulce: {sweetSpot.sweetTopics} temas ({sweetSpot.sweetProbability}%)
                  </h3>
                  <span
                    className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono ${viabilityBadgeCls}`}
                  >
                    {pacePlan.viability} · {pacePlan.hoursPerTargetTopic} h/t
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {tribunal.targetTopics !== sweetSpot.sweetTopics && (
                  <button
                    type="button"
                    onClick={() => onUpdateTribunal({ targetTopics: sweetSpot.sweetTopics })}
                    className="px-2 py-0.5 rounded bg-white border border-slateBlue/35 text-[10.5px] font-semibold text-slateBlue hover:bg-slateBlueLight cursor-pointer whitespace-nowrap"
                  >
                    Aplicar {sweetSpot.sweetTopics} temas
                  </button>
                )}
                <div className="text-right leading-none">
                  <span className="text-base font-black font-mono tabular-nums text-slateBlue">
                    {currentTargetProb}%
                  </span>
                  <span className="text-[9.5px] font-bold text-inkMuted ml-1">
                    ({tribunal.targetTopics} t.)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white/80 rounded-full h-1 overflow-hidden border border-slate-200">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, currentTargetProb)}%` }}
              />
            </div>
          </div>

          {/* Tabla Compacta de Probabilidades */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="text-xs font-bold text-ink">
                Curva de Probabilidad de Bola (Hipergeométrica)
              </h4>
              <span className="text-[10px] font-mono text-inkMuted">Fórmula Oficial BOE/BON</span>
            </div>
            <div className="overflow-x-auto custom-scroll touch-pan-x">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-inkMuted text-[10.5px]">
                    <th className="py-1 px-2">Temas estudiados</th>
                    <th className="py-1 px-2 text-center">Prob. ≥ 1</th>
                    <th className="py-1 px-2 text-center">Seguridad</th>
                    <th className="py-1 px-2 text-right">Riesgo Fuera</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-[10.5px]">
                  {curveRows.map((row) => {
                    const isSweet = row.isSweetSpot;
                    const badgeClass =
                      row.securityLabel === 'Insuficiente'
                        ? 'bg-red-100 text-red-700'
                        : row.securityLabel === 'Aceptable'
                          ? 'bg-amberLight text-amberAlert'
                          : row.securityLabel === 'Óptimo'
                            ? 'bg-salvia text-white'
                            : 'bg-slate-100 text-slate-700';

                    return (
                      <tr
                        key={row.topics}
                        onClick={() => onUpdateTribunal({ targetTopics: row.topics })}
                        className={`cursor-pointer transition-colors ${
                          isSweet
                            ? 'bg-salviaLight/50 font-bold text-salvia'
                            : 'text-slate-600 hover:bg-paper'
                        }`}
                      >
                        <td className="py-1 px-2">
                          <div className="flex items-center gap-1">
                            <span>
                              {isSweet ? `★ ${row.topics} temas` : `${row.topics} temas`}
                            </span>
                            {isSweet && (
                              <span className="text-[8.5px] bg-salvia text-white px-1 py-0.2 rounded font-sans font-bold">
                                META
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-1 px-2 text-center ${
                            isSweet ? 'text-xs font-extrabold' : 'font-semibold'
                          }`}
                        >
                          {row.probability}%
                        </td>
                        <td className="py-1 px-2 text-center">
                          <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-sans font-semibold ${badgeClass}`}>
                            {row.securityLabel}
                          </span>
                        </td>
                        <td
                          className={`py-1 px-2 text-right ${
                            row.securityLabel === 'Insuficiente'
                              ? 'text-red-600'
                              : row.securityLabel === 'Aceptable'
                                ? 'text-amber-700'
                                : isSweet
                                  ? 'font-bold'
                                  : 'text-slate-500'
                          }`}
                        >
                          {row.risk}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dos Columnas: Izquierda Legislación Necesaria (Checklist) / Derecha Legislación Subida */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Scale className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
                  Legislación Navarra · {activeSpecialtyObj.label}
                </h3>
                <InfoButton guideKey="navarraNormativa" />
                <span className="text-[10px] font-semibold text-salvia font-mono tabular-nums">
                  ({normativa.filter(n => n.verified).length}/{normativa.length} activas · {uploadedCount} subidas)
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={legislationInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.json"
                  multiple
                  onChange={(e) => void handleLegislationFileChange(e)}
                  className="hidden"
                />
                {onUploadLegislationFiles && (
                  <button
                    type="button"
                    disabled={uploadingLegislation}
                    onClick={() => legislationInputRef.current?.click()}
                    className="px-2 py-1 rounded-md bg-slateBlueLight hover:bg-blue-100 border border-slateBlue/30 text-slateBlue text-[10.5px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                  >
                    {uploadingLegislation ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <Plus className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {uploadingLegislation ? 'Subiendo...' : 'Subir Legislación'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Columna Izquierda: Legislación Necesaria (Checklist) */}
              <div className="bg-paper rounded-lg border border-slate-200 p-2 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-ink border-b border-slate-200 pb-1">
                  <span>Legislación Necesaria (Checklist)</span>
                  <span className="font-mono text-salvia">{normativa.filter(n => n.verified).length}/{normativa.length}</span>
                </div>
                {normativa.length === 0 ? (
                  <div className="p-2 text-center text-[10.5px] text-inkMuted">
                    No hay normativas registradas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto custom-scroll">
                    {normativa.map((item) => (
                      <div
                        key={`req-${item.id}`}
                        className={`px-2 py-1 rounded-md border text-xs flex items-center justify-between gap-1.5 ${
                          item.verified
                            ? 'border-salvia/35 bg-salviaLight/15'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <label
                          htmlFor={`diag-norm-${item.id}`}
                          className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer"
                          title={item.description}
                        >
                          <input
                            id={`diag-norm-${item.id}`}
                            type="checkbox"
                            checked={item.verified}
                            onChange={() => onToggleNormativa(item.id)}
                            className="accent-salvia rounded w-3.5 h-3.5 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1">
                            <span
                              className={`text-[10.5px] leading-tight truncate block ${
                                item.verified ? 'font-semibold text-ink' : 'font-medium text-inkMuted'
                              }`}
                            >
                              {item.title}
                            </span>
                            <span className="text-[9px] text-inkMuted truncate block">
                              {item.code}
                            </span>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => setViewingNormativa(item)}
                          className="p-1 rounded text-slateBlue hover:bg-slateBlueLight/60 transition-colors shrink-0 cursor-pointer"
                          title="Ver detalle y cita"
                          aria-label={`Ver ${item.title}`}
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Columna Derecha: Legislación Subida */}
              <div className="bg-paper rounded-lg border border-slate-200 p-2 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-ink border-b border-slate-200 pb-1">
                  <span>Legislación Subida ({normativa.filter(n => n.isUploaded || n.fileId).length})</span>
                  <span className="font-mono text-slateBlue">Documentos PDF</span>
                </div>
                {normativa.filter(n => n.isUploaded || n.fileId).length === 0 ? (
                  <div className="p-4 text-center text-[10.5px] text-inkMuted border border-dashed border-slate-300 rounded bg-white">
                    No has subido ningún documento de legislación todavía.
                  </div>
                ) : (
                  <div className="space-y-1 max-h-64 overflow-y-auto custom-scroll">
                    {normativa.filter(n => n.isUploaded || n.fileId).map((item) => (
                      <div
                        key={`up-${item.id}`}
                        className="px-2 py-1.5 rounded-md border border-salvia/30 bg-salviaLight/20 text-xs flex items-center justify-between gap-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10.5px] font-bold text-ink truncate">
                              {item.fileName || item.title}
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-salviaLight text-salvia border border-salvia/30 shrink-0 whitespace-nowrap">
                              ✓ Subida
                            </span>
                          </div>
                          <span className="text-[9px] font-mono text-inkMuted truncate block">
                            {item.fileSize || item.code}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setViewingNormativa(item)}
                            className="p-1 rounded text-slateBlue hover:bg-white transition-colors cursor-pointer"
                            title="Ver detalle"
                            aria-label={`Ver ${item.title}`}
                          >
                            <Eye className="w-3 h-3" />
                          </button>
                          {item.fileId && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadNormativa(item)}
                              className="p-1 rounded text-slateBlue hover:bg-white transition-colors cursor-pointer"
                              title="Descargar archivo en tu ordenador"
                              aria-label={`Descargar ${item.fileName || item.title}`}
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          )}
                          {onDeleteNormativa && (
                            <button
                              type="button"
                              onClick={() => {
                                if (item.fileId) void deletePdfBlob(item.fileId);
                                onDeleteNormativa(item.id);
                                setDiagNotice(`Norma "${item.title}" eliminada.`);
                              }}
                              className="p-1 rounded text-inkMuted hover:text-red-600 hover:bg-white transition-colors cursor-pointer"
                              title="Eliminar norma"
                              aria-label={`Eliminar ${item.title}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra inferior de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div>
          {onResetWorkspace &&
            (confirmReset ? (
              <div className="inline-flex items-center gap-2 bg-amberLight/70 border border-amberAlert/40 rounded-lg px-2.5 py-1 text-[11px]">
                <span className="font-semibold text-amber-900">
                  ¿Restaurar todos los datos por defecto?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetWorkspace();
                  }}
                  className="px-2 py-0.5 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-0.5 rounded bg-white text-ink border border-slate-300 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-[11px] text-inkMuted hover:text-ink font-medium inline-flex items-center gap-1.5 px-2 py-1 rounded hover:bg-paperDark transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Restaurar datos por defecto</span>
              </button>
            ))}
        </div>
        <button
          type="button"
          onClick={onNextScreen}
          className="px-3.5 py-1.5 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Confirmar Selección y Pasar al Planificador</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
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
