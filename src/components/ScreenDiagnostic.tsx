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
          if (onLoadTopicsFromJson) {
            onLoadTopicsFromJson(parsedTopics, file.name, sizeLabel);
          }
          setDiagNotice(
            `¡Cargados ${parsedTopics.length} temas con su título y contenido desde "${file.name}" en toda la aplicación!`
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
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-mono font-bold text-slateBlue bg-slateBlueLight px-2 py-0.5 rounded">
            FASE 1
          </span>
          <h1 className="text-lg font-bold text-ink">
            Diagnóstico Estratégico y Auditoría de Temario
          </h1>
          <InfoButton guideKey="probability" />
        </div>
        <p className="text-xs text-inkMuted mt-0.5">
          Analiza tus probabilidades exactas ante el tribunal en Navarra, carga tu temario oficial (PDF, TXT o JSON) y activa la legislación aplicable.
        </p>
      </div>

      {diagNotice && (
        <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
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

      {/* Resumen de Progreso en la Pantalla Inicial */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-salvia shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              Progreso actual de tu preparación
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="text-xs font-semibold text-slateBlue hover:underline flex items-center gap-1 whitespace-nowrap"
          >
            <span>Ir al Dashboard de temas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-paper rounded-lg border border-slate-200/80 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block">
              Temas Listos / Meta
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5 font-mono tabular-nums">
              <span className="text-lg font-black text-salvia">{progressStats.readyCount}</span>
              <span className="text-[11px] text-inkMuted">/ {tribunal.targetTopics} meta</span>
            </div>
            <div className="w-full bg-slate-200/70 rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${progressStats.goalPct}%` }}
              />
            </div>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block">
              Probabilidad Real Hoy
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5 font-mono tabular-nums">
              <span className="text-lg font-black text-slateBlue">{progressStats.actualProb}%</span>
              <span className="text-[11px] text-inkMuted">de {currentTargetProb}%</span>
            </div>
            <p className="text-[10px] text-inkMuted mt-1">
              {progressStats.draftingCount} en redacción · {progressStats.selectedCount} elegidos
            </p>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block">
              Bloques Cubiertos
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5 font-mono tabular-nums">
              <span className="text-lg font-black text-ink">{progressStats.blocksCount}</span>
              <span className="text-[11px] text-inkMuted">
                / {progressStats.totalBlocksCount} bloques
              </span>
            </div>
            <p className="text-[10px] text-inkMuted mt-1">
              {verifiedCount}/{normativa.length} leyes activas
            </p>
          </div>

          <div className="bg-paper rounded-lg border border-slate-200/80 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted block">
              Constancia y Repaso
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5 font-mono tabular-nums">
              <span className="text-lg font-black text-ink">{reviewSessionsCount}</span>
              <span className="text-[11px] text-inkMuted">sesiones</span>
            </div>
            <p className="text-[10px] text-salvia font-semibold mt-1">
              Racha actual: {streakDays} días
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Formulario Compacto + Tiempo + Drag & Drop */}
        <div className="lg:col-span-5 bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
            Parámetros del Tribunal y Tiempo
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <span className="block text-[11px] font-semibold text-ink mb-1">
                Especialidad
              </span>
              <div className="w-full text-xs bg-paper border border-slate-300 rounded-md px-2.5 py-1.5 text-ink font-semibold flex items-center justify-between gap-2">
                <span>Geografía e Historia (Secundaria)</span>
                <span className="text-[10px] font-mono text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded">
                  Navarra
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="diag-total-topics"
                className="block text-[11px] font-semibold text-ink mb-1"
              >
                Total Temas Oficial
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
                className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded-md p-1.5 text-center font-bold text-ink focus:outline-none focus:border-slateBlue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="diag-balls"
                className="block text-[11px] font-semibold text-ink mb-1"
              >
                Bolas en Sorteo
              </label>
              <select
                id="diag-balls"
                value={tribunal.ballsDrawn}
                onChange={(e) =>
                  onUpdateTribunal({ ballsDrawn: Number(e.target.value) as 3 | 4 | 5 })
                }
                className="w-full text-xs font-mono bg-paper border border-slate-300 rounded-md p-1.5 text-ink focus:outline-none focus:border-slateBlue"
              >
                <option value={5}>5 bolas (≥ 51 temas)</option>
                <option value={4}>4 bolas (26–50 temas)</option>
                <option value={3}>3 bolas (≤ 25 temas)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="diag-target"
                className="block text-[11px] font-semibold text-ink mb-1"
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
                className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded-md p-1.5 text-center font-bold text-slateBlue focus:outline-none focus:border-slateBlue"
              />
            </div>
          </div>

          {/* Parámetros de Tiempo Disponibles */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="diag-days-exam"
                  className="block text-[11px] font-semibold text-ink mb-1"
                >
                  Días hasta examen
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
                  className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded-md p-1.5 text-center font-bold text-ink focus:outline-none focus:border-slateBlue"
                />
              </div>

              <div>
                <label
                  htmlFor="diag-weekly-hours"
                  className="block text-[11px] font-semibold text-ink mb-1"
                >
                  Horas/semana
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
                  className="w-full text-xs font-mono tabular-nums bg-paper border border-slate-300 rounded-md p-1.5 text-center font-bold text-slateBlue focus:outline-none focus:border-slateBlue"
                />
              </div>

              <div>
                <label
                  htmlFor="diag-exam-date"
                  className="block text-[11px] font-semibold text-ink mb-1 flex items-center gap-1"
                >
                  <Calendar className="w-3 h-3 text-slateBlue shrink-0" />
                  <span>Fecha objetivo</span>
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
                  className="w-full text-[11px] font-mono bg-paper border border-slate-300 rounded-md p-1.5 text-ink focus:outline-none focus:border-slateBlue"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-paper p-2.5 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 flex-wrap font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 text-ink">
                    <Clock className="w-3 h-3 text-slateBlue shrink-0" />
                    <strong>{pacePlan.totalAvailableHours} h</strong>
                    <span className="font-sans text-inkMuted">
                      totales ({pacePlan.totalWeeks} sem.)
                    </span>
                  </span>
                  <span className="text-slateBlue font-bold">
                    {pacePlan.hoursPerTargetTopic} h/tema
                    <span className="font-sans font-normal text-inkMuted">
                      {' '}
                      (meta {tribunal.targetTopics})
                    </span>
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${viabilityBadgeCls}`}
                >
                  Viabilidad: {pacePlan.viability}
                </span>
              </div>
              <p className="text-[10px] text-inkMuted leading-snug">{pacePlan.viabilityDetail}</p>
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

                {tribunal.extractedEpigraphs.length > 0 && (
                  <ul className="text-[10px] text-inkMuted space-y-0.5 pl-1 font-mono">
                    {tribunal.extractedEpigraphs.map((ep, idx) => (
                      <li key={idx} className="truncate">
                        • {ep}
                      </li>
                    ))}
                  </ul>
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

        {/* Panel de Resultados & Punto Dulce */}
        <div className="lg:col-span-7 space-y-3">
          {/* Tarjeta Destacada "Punto Dulce" */}
          <div className="bg-gradient-to-br from-slateBlueLight to-emerald-50/60 p-4 rounded-xl border border-slateBlue/20 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-salvia bg-salviaLight px-2.5 py-0.5 rounded-full border border-salvia/30">
                    RECOMENDACIÓN ÓPTIMA
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border font-mono ${viabilityBadgeCls}`}
                  >
                    Viabilidad: {pacePlan.viability} · {pacePlan.hoursPerTargetTopic} h/tema
                  </span>
                  {tribunal.targetTopics !== sweetSpot.sweetTopics && (
                    <button
                      type="button"
                      onClick={() => onUpdateTribunal({ targetTopics: sweetSpot.sweetTopics })}
                      className="text-[11px] font-semibold text-slateBlue underline hover:text-blue-900"
                    >
                      Aplicar {sweetSpot.sweetTopics} temas
                    </button>
                  )}
                </div>
                <h3 className="text-base font-bold text-ink mt-1.5">
                  Punto Dulce: {sweetSpot.sweetTopics} temas para {sweetSpot.sweetProbability}% de éxito
                </h3>
                <p className="text-xs text-inkMuted mt-1 leading-relaxed">
                  {sweetSpot.extraGainText}
                </p>
              </div>
              <div className="text-right pl-2 shrink-0">
                <div className="text-2xl font-black font-mono tabular-nums text-slateBlue">
                  {currentTargetProb}%
                </div>
                <span className="text-[10px] uppercase font-bold text-inkMuted block">
                  Meta ({tribunal.targetTopics} t.)
                </span>
              </div>
            </div>

            <div className="mt-3 bg-white/80 rounded-full h-2 overflow-hidden border border-slate-200">
              <div
                className="bg-salvia h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, currentTargetProb)}%` }}
              />
            </div>
          </div>

          {/* Tabla Compacta de Probabilidades */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-ink">
                Curva de Probabilidad de Bola (Hipergeométrica)
              </h4>
              <span className="text-[10px] font-mono text-inkMuted">Fórmula Oficial BOE/BON</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-inkMuted text-[11px]">
                    <th className="py-1.5 px-2">Temas estudiados</th>
                    <th className="py-1.5 px-2 text-center">Prob. al menos 1</th>
                    <th className="py-1.5 px-2 text-center">Seguridad</th>
                    <th className="py-1.5 px-2 text-right">Riesgo Quedar Fuera</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-[11px]">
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
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1.5">
                            <span>
                              {isSweet ? `★ ${row.topics} temas` : `${row.topics} temas`}
                            </span>
                            {isSweet && (
                              <span className="text-[9px] bg-salvia text-white px-1.5 py-0.5 rounded font-sans font-bold">
                                META
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-2 px-2 text-center ${
                            isSweet ? 'text-sm font-extrabold' : 'font-semibold'
                          }`}
                        >
                          {row.probability}%
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold ${badgeClass}`}>
                            {row.securityLabel}
                          </span>
                        </td>
                        <td
                          className={`py-2 px-2 text-right ${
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
        </div>
      </div>

      {/* Checklist de Normativa Esencial de Navarra + Legislación Subida */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Scale className="w-4 h-4 text-slateBlue shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
              Legislación y Normativa · Navarra
            </h3>
            <InfoButton guideKey="navarraNormativa" />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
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
                className="px-2.5 py-1.5 rounded-lg bg-slateBlueLight hover:bg-blue-100 border border-slateBlue/30 text-slateBlue text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {uploadingLegislation ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {uploadingLegislation ? 'Subiendo norma...' : 'Subir Legislación (PDF/TXT/JSON)'}
                </span>
              </button>
            )}
            <span className="text-[11px] font-semibold text-salvia font-mono tabular-nums">
              {verifiedCount} de {normativa.length} activas
            </span>
          </div>
        </div>

        <p className="text-[11px] text-inkMuted">
          Toda la legislación que subas aparecerá aquí en la página de inicio y podrás activarla o desactivarla para{' '}
          <strong className="text-ink">{activeSpecialtyObj.label}</strong>.
        </p>

        {/* Listado único de checks de la normativa foral (3 decretos base + ampliables) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
          {normativa.map((item) => (
            <div
              key={item.id}
              className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2.5 ${
                item.verified
                  ? 'border-salvia/40 bg-salviaLight/20 shadow-xs'
                  : 'border-dashed border-slate-300 bg-paper/60 opacity-80'
              }`}
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.verified}
                    onChange={() => onToggleNormativa(item.id)}
                    className="mt-0.5 accent-salvia rounded w-4 h-4 shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-xs ${item.verified ? 'font-bold text-ink' : 'font-semibold text-inkMuted'}`}>
                        {item.title}
                      </span>
                      {item.isUploaded ? (
                        <span className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-salviaLight text-salvia border border-salvia/30">
                          {item.fileName ? 'PDF Subido' : 'Subida'}
                        </span>
                      ) : (
                        <span className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slateBlueLight text-slateBlue border border-slateBlue/25">
                          Oficial
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-inkMuted mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </label>

                {/* Cajeta destacada para el archivo PDF subido */}
                {item.fileName && (
                  <div className="p-1.5 rounded-lg bg-white border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2 text-[9px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                      <span className="font-mono text-ink font-semibold truncate" title={item.fileName}>
                        {item.fileName}
                      </span>
                      {item.fileSize && (
                        <span className="text-inkMuted font-mono shrink-0 text-[8.5px]">
                          ({item.fileSize})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingNormativa(item)}
                        className="px-1.5 py-0.5 rounded bg-slateBlueLight hover:bg-blue-100 text-slateBlue text-[8.5px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer"
                        title={`Consultar ${item.fileName}`}
                      >
                        <Eye className="w-2.5 h-2.5" />
                        <span>Ver PDF</span>
                      </button>
                      {item.fileId && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadNormativa(item)}
                          className="p-1 rounded text-inkMuted hover:text-slateBlue hover:bg-slate-50 transition-colors cursor-pointer"
                          title={`Descargar ${item.fileName}`}
                          aria-label={`Descargar ${item.fileName}`}
                        >
                          <Download className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {item.quote && (
                  <p className="text-[9.5px] text-ink/80 italic bg-white/70 rounded p-1.5 border border-slate-200/60 leading-snug">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 text-[9px]">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-semibold ${
                      item.verified ? 'text-salvia' : 'text-amberAlert'
                    }`}
                  >
                    {item.verified ? '✓ Activa en el temario' : '○ Desactivada'}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {!item.fileName && (
                    <button
                      type="button"
                      onClick={() => setViewingNormativa(item)}
                      className="text-slateBlue font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Eye className="w-2.5 h-2.5" />
                      <span>Ver cita</span>
                    </button>
                  )}
                  {item.isUploaded && onDeleteNormativa && (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.fileId) void deletePdfBlob(item.fileId);
                        onDeleteNormativa(item.id);
                        setDiagNotice(`Norma "${item.title}" eliminada.`);
                      }}
                      className="p-1 rounded text-inkMuted hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Eliminar norma"
                      aria-label={`Eliminar ${item.title}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            {onResetWorkspace &&
              (confirmReset ? (
                <div className="inline-flex items-center gap-2 bg-amberLight/70 border border-amberAlert/40 rounded-lg px-2.5 py-1.5 text-[11px]">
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
            className="px-4 py-2 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Confirmar Selección y Pasar al Planificador</span>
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
