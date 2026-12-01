import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  ListChecks,
  Lock,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { AiCompareResult, BlankSheetSession, TopicItem } from '../types';
import { downloadBlankSheetAsDocx, downloadBlankSheetAsTxt } from '../utils/exporters';
import { requestAiCompareRecall } from '../utils/pdfSummarize';
import { countWords, evaluateRecallLocally } from '../utils/probability';
import { RichTextEditor, SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';

interface ScreenBlankSheetProps {
  blankSheet: BlankSheetSession;
  topics: TopicItem[];
  specialtyLabel?: string;
  onUpdateBlankSheet: (patch: Partial<BlankSheetSession>) => void;
  onSaveNow: () => void;
  onSaveToTopicVersion?: (topicId: string, titleText: string, recallHtml: string) => void;
  onSwitchBlankSheetTopic: (topicId: string) => void;
  onCompleteReviewSession: () => void;
  onGoToWorkspace: (topicId: string) => void;
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ScreenBlankSheet: React.FC<ScreenBlankSheetProps> = ({
  blankSheet,
  topics,
  specialtyLabel = 'Geografía e Historia (Secundaria - Navarra)',
  onUpdateBlankSheet,
  onSaveNow,
  onSaveToTopicVersion,
  onSwitchBlankSheetTopic,
  onCompleteReviewSession,
  onGoToWorkspace,
}) => {
  const [aiCompareLoading, setAiCompareLoading] = useState(false);
  const [aiCompareError, setAiCompareError] = useState<string | null>(null);
  const [aiCompareResult, setAiCompareResult] = useState<AiCompareResult | null>(null);
  const [sessionLogged, setSessionLogged] = useState(false);
  const [sheetNotice, setSheetNotice] = useState<string | null>(null);
  const [docxExporting, setDocxExporting] = useState(false);

  useEffect(() => {
    if (!sheetNotice) return;
    const timer = window.setTimeout(() => setSheetNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [sheetNotice]);

  useEffect(() => {
    if (!aiCompareError) return;
    const timer = window.setTimeout(() => setAiCompareError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [aiCompareError]);

  const activeTopic =
    topics.find((t) => t.id === blankSheet.topicId) ?? topics[0];

  useEffect(() => {
    if (!blankSheet.isRunning || blankSheet.isComparing) return;
    const interval = window.setInterval(() => {
      onUpdateBlankSheet({
        remainingSeconds: Math.max(0, blankSheet.remainingSeconds - 1),
        isRunning: blankSheet.remainingSeconds - 1 > 0,
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [blankSheet.isRunning, blankSheet.isComparing, blankSheet.remainingSeconds, onUpdateBlankSheet]);

  const recallWordCount = countWords(blankSheet.recallText);

  const comparisonTarget = useMemo(() => {
    const introPlain = stripHtmlToPlainText(activeTopic.intro).trim();
    const bodyPlain = stripHtmlToPlainText(activeTopic.body).trim();
    const conclusionPlain = stripHtmlToPlainText(activeTopic.conclusion).trim();
    const jsonPlain = stripHtmlToPlainText(activeTopic.jsonContent ?? '').trim();

    const isAutoIntro =
      !introPlain ||
      (introPlain.startsWith('El estudio de "') &&
        (introPlain.includes('conforme al Decreto Foral 67/2022 de Navarra.') ||
          introPlain.includes('conforme a la normativa vigente en la Comunidad Foral de Navarra.') ||
          introPlain.includes('pensamiento histórico-geográfico riguroso.')));

    const isAutoConclusion =
      !conclusionPlain ||
      conclusionPlain.startsWith('Conclusión y Situación de Aprendizaje en el aula de Navarra para "') ||
      conclusionPlain.includes('fundamenta una Situación de Aprendizaje inclusiva bajo el DF 72/2021.') ||
      conclusionPlain.includes('orientada a la evaluación formativa y competencial.');

    const isAutoOrRawJsonBody =
      !bodyPlain ||
      bodyPlain === jsonPlain ||
      bodyPlain.startsWith('Desarrollo científico y base de conocimiento de "') ||
      bodyPlain.startsWith('1. MARCO CONCEPTUAL Y EPÍGRAFES OFICIALES\nDesarrollo de "') ||
      bodyPlain.startsWith('1. MARCO CONCEPTUAL Y CIENTÍFICO\nDesarrollo sistemático');

    const hasUserPersonalVersion = (activeTopic.versions ?? []).some(
      (v) =>
        v.label.includes('Guardado manual') ||
        v.label.includes('Versión personal') ||
        v.label.includes('Desarrollo IA') ||
        v.label.includes('Resumen IA') ||
        v.label.includes('Folio en Blanco')
    );

    const hasCustomWorkspaceDraft =
      hasUserPersonalVersion ||
      !isAutoIntro ||
      !isAutoConclusion ||
      !isAutoOrRawJsonBody;

    if (!hasCustomWorkspaceDraft && jsonPlain) {
      return {
        mode: 'json' as const,
        masterPlainText: jsonPlain,
      };
    }

    const combinedWorkspace = [introPlain, bodyPlain, conclusionPlain]
      .filter(Boolean)
      .join('\n');

    return {
      mode: 'workspace' as const,
      masterPlainText: combinedWorkspace || jsonPlain,
    };
  }, [activeTopic]);

  const masterPlainText = comparisonTarget.masterPlainText;
  const masterWordCount = countWords(masterPlainText);

  const localEvaluation = useMemo(
    () => evaluateRecallLocally(blankSheet.recallText, masterPlainText),
    [blankSheet.recallText, masterPlainText]
  );

  const displayedRetention = aiCompareResult
    ? aiCompareResult.retentionPercent
    : localEvaluation.retentionPercent;

  const handleToggleCorrection = () => {
    onSaveNow();
    const nextComparing = !blankSheet.isComparing;
    onUpdateBlankSheet({
      isComparing: nextComparing,
      isRunning: false,
    });
    if (!nextComparing) {
      setSessionLogged(false);
    }
  };

  const handleRunAiComparison = async () => {
    setAiCompareLoading(true);
    setAiCompareError(null);
    try {
      const data = await requestAiCompareRecall({
        topicNumber: activeTopic.number,
        topicTitle: activeTopic.title,
        recallText: stripHtmlToPlainText(blankSheet.recallText),
        masterText: masterPlainText,
      });
      setAiCompareResult(data);
    } catch (err: unknown) {
      setAiCompareError(
        err instanceof Error ? err.message : 'Error al conectar con el análisis IA.'
      );
    } finally {
      setAiCompareLoading(false);
    }
  };

  const handleMarkSessionCompleted = () => {
    if (!sessionLogged) {
      onCompleteReviewSession();
      onSaveNow();
      setSessionLogged(true);
      setSheetNotice('Sesión de repaso registrada y guardada en tu progreso.');
    }
  };

  const handleSaveDraft = () => {
    onSaveNow();
    setSheetNotice('Borrador del folio en blanco guardado en este navegador.');
  };

  const handleSaveIntoTopic = () => {
    onSaveNow();
    if (onSaveToTopicVersion) {
      onSaveToTopicVersion(activeTopic.id, blankSheet.titleText, blankSheet.recallText);
      setSheetNotice(`Guardado en el historial de versiones del Tema ${activeTopic.number}.`);
    } else {
      setSheetNotice('Texto guardado correctamente.');
    }
  };

  const handleDownloadDocx = async () => {
    setDocxExporting(true);
    try {
      await downloadBlankSheetAsDocx(
        blankSheet.titleText,
        blankSheet.recallText,
        specialtyLabel
      );
      setSheetNotice('Documento Word (.docx) descargado correctamente.');
    } finally {
      setDocxExporting(false);
    }
  };

  const handleDownloadTxt = () => {
    downloadBlankSheetAsTxt(blankSheet.titleText, blankSheet.recallText);
    setSheetNotice('Archivo de texto (.txt) descargado correctamente.');
  };

  const handlePrint = () => {
    onSaveNow();
    window.print();
  };

  const handleInsertExamTemplate = () => {
    const templateHtml =
      `<h3>INTRODUCCIÓN Y JUSTIFICACIÓN CURRICULAR</h3>` +
      `<p>Contextualización del tema en Navarra según la normativa vigente (${activeTopic.normativaCode}).</p>` +
      `<h3>1. DESARROLLO DEL PRIMER EPÍGRAFE</h3>` +
      `<p>Conceptos fundamentales y marco teórico...</p>` +
      `<h3>2. DESARROLLO DEL SEGUNDO EPÍGRAFE</h3>` +
      `<p>Análisis específico y aplicación práctica...</p>` +
      `<h3>CONCLUSIÓN Y TRASPOSICIÓN DIDÁCTICA</h3>` +
      `<p>Situación de Aprendizaje en el aula navarra con medidas inclusivas DUA.</p>`;

    const plainCurrent = stripHtmlToPlainText(blankSheet.recallText).trim();
    const nextHtml = plainCurrent
      ? `${blankSheet.recallText}<hr/>${templateHtml}`
      : templateHtml;
    onUpdateBlankSheet({ recallText: nextHtml });
    setSheetNotice('Plantilla de estructura de examen insertada en el editor.');
  };

  const handleClearSheet = () => {
    if (!stripHtmlToPlainText(blankSheet.recallText).trim()) return;
    onUpdateBlankSheet({ recallText: '' });
    setSheetNotice('Lienzo limpiado para empezar una nueva evocación.');
  };

  return (
    <>
      <section className="no-print space-y-4">
        {/* Barra Superior de Concentración y Acciones */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              {blankSheet.isRunning && !blankSheet.isComparing ? (
                <span className="w-2.5 h-2.5 rounded-full bg-amberAlert animate-pulse shrink-0" />
              ) : (
                <span className="w-2.5 h-2.5 rounded-full bg-slateBlue shrink-0" />
              )}
              <span className="text-xs font-bold uppercase tracking-wider text-ink whitespace-nowrap">
                Modo Reto: Folio en Blanco (Evocación Activa)
              </span>
              <select
                value={activeTopic.id}
                onChange={(e) => {
                  onSaveNow();
                  setAiCompareResult(null);
                  setAiCompareError(null);
                  setSessionLogged(false);
                  onSwitchBlankSheetTopic(e.target.value);
                }}
                aria-label="Seleccionar tema para el reto"
                className="text-xs font-medium text-ink bg-paper border border-slate-200 rounded-md px-2.5 py-1.5 max-w-full sm:max-w-xl truncate focus:outline-none focus:border-slateBlue cursor-pointer"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    Tema {t.number}: {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 bg-paperDark border border-slate-300 px-3 py-1 rounded-lg">
                <Clock className="w-4 h-4 text-slateBlue shrink-0" />
                <span className="font-mono tabular-nums text-base font-extrabold text-slateBlue tracking-wider">
                  {formatTimer(blankSheet.remainingSeconds)}
                </span>
              </div>

              {!blankSheet.isComparing && (
                <>
                  <button
                    type="button"
                    onClick={() => onUpdateBlankSheet({ isRunning: !blankSheet.isRunning })}
                    className="p-2 rounded-lg bg-paper border border-slate-200 hover:bg-slate-100 text-ink transition-colors"
                    aria-label={blankSheet.isRunning ? 'Pausar temporizador' : 'Iniciar temporizador'}
                    title={blankSheet.isRunning ? 'Pausar' : 'Iniciar'}
                  >
                    {blankSheet.isRunning ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBlankSheet({
                        remainingSeconds: blankSheet.initialSeconds,
                        isRunning: false,
                      })
                    }
                    className="p-2 rounded-lg bg-paper border border-slate-200 hover:bg-slate-100 text-inkMuted hover:text-ink transition-colors"
                    aria-label="Reiniciar temporizador a 30 minutos"
                    title="Reiniciar 30:00"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleToggleCorrection}
                className="px-3.5 py-1.5 bg-salvia hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                {blankSheet.isComparing ? 'Seguir Editando' : 'Finalizar y Comparar'}
              </button>
            </div>
          </div>

          {/* Barra de Edición, Guardado, Descarga e Impresión */}
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {!blankSheet.isComparing && (
                <>
                  <button
                    type="button"
                    onClick={handleInsertExamTemplate}
                    className="px-2.5 py-1.5 rounded-lg bg-paperDark hover:bg-slate-200 border border-slate-200 text-ink font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>Insertar plantilla de examen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSheet}
                    className="px-2.5 py-1.5 rounded-lg bg-paper hover:bg-red-50 border border-slate-200 hover:border-red-200 text-inkMuted hover:text-red-700 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Limpiar folio</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-2.5 py-1.5 rounded-lg bg-salvia text-white hover:bg-emerald-800 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span>Guardar borrador</span>
              </button>

              <button
                type="button"
                onClick={handleSaveIntoTopic}
                className="px-2.5 py-1.5 rounded-lg bg-slateBlueLight text-slateBlue border border-slateBlue/30 hover:bg-blue-100 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Guardar en Tema</span>
              </button>

              <button
                type="button"
                disabled={docxExporting}
                onClick={() => void handleDownloadDocx()}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-paperDark text-ink font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{docxExporting ? 'Generando...' : 'Word (.docx)'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTxt}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-paperDark text-ink font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                <span>Texto (.txt)</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-2.5 py-1.5 rounded-lg bg-slateBlue hover:bg-blue-900 text-white font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Imprimir / PDF</span>
              </button>
            </div>
          </div>
        </div>

        {sheetNotice && (
          <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{sheetNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSheetNotice(null)}
              className="p-0.5 rounded hover:bg-white/60"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ESTADO 1: LIENZO LIMPIO DE ESCRITURA CON FORMATO Y GUARDADO */}
        {!blankSheet.isComparing ? (
          <div className="space-y-3">
            <div className="bg-slate-100 border border-slate-300 rounded-lg px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-inkMuted">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  <strong>Apuntes y notas bloqueados:</strong> Confía únicamente en tu memoria de trabajo. El esfuerzo de recuperación consolida la huella neuronal.
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-ink font-semibold whitespace-nowrap">
                {recallWordCount} palabras escritas
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 md:p-6 space-y-3">
              <input
                type="text"
                value={blankSheet.titleText}
                onChange={(e) => onUpdateBlankSheet({ titleText: e.target.value })}
                aria-label="Título del tema evocado"
                className="w-full text-lg font-bold text-ink border-b border-slate-200 focus:border-slateBlue focus:outline-none pb-2 font-serif"
              />
              <RichTextEditor
                id={`blank-sheet-editor-${blankSheet.topicId}`}
                value={blankSheet.recallText}
                onChange={(nextVal) => onUpdateBlankSheet({ recallText: nextVal })}
                onSave={handleSaveDraft}
                minHeightClass="min-h-[440px]"
                accentColor="blue"
                baseFontSize={blankSheet.editorFontSize ?? '14px'}
                onBaseFontSizeChange={(size) => onUpdateBlankSheet({ editorFontSize: size })}
                placeholder={`Escribe aquí tu esquema o redacción directa desde la memoria sin consultar nada:\n1. ¿Cuál era la introducción fija?\n2. Epígrafes principales...\n3. Elementos forales de Navarra...\n4. Conclusión y aplicación en el aula...`}
              />
            </div>
          </div>
        ) : (
          /* ESTADO 2: VISTA COMPARATIVA POSTERIOR (LADO A LADO) */
          <div className="space-y-3">
            <div className="bg-salviaLight border border-salvia/30 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-salvia uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Ejercicio Concluido · Diagnóstico Comparativo Lado a Lado</span>
                </h3>
                <p className="text-xs text-inkMuted mt-0.5">
                  {comparisonTarget.mode === 'json'
                    ? 'Compara lo que evocaste de memoria (izquierda) frente al contenido base cargado desde el JSON (derecha).'
                    : 'Compara lo que evocaste de memoria (izquierda) frente a tu redacción en Espacio Tema Cajas 1–4 (derecha).'}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded bg-white text-slateBlue border border-slate-200">
                  Índice de Retención: {displayedRetention}%
                </span>
                <button
                  type="button"
                  disabled={aiCompareLoading}
                  onClick={() => void handleRunAiComparison()}
                  className="px-2.5 py-1 rounded bg-slateBlue text-white text-xs font-semibold hover:bg-blue-900 flex items-center gap-1 disabled:opacity-60"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{aiCompareLoading ? 'Evaluando...' : 'Auditoría IA'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleCorrection}
                  className="text-xs text-slateBlue hover:underline font-semibold"
                >
                  Volver a editar
                </button>
              </div>
            </div>

            {aiCompareError && (
              <div className="bg-amberLight border border-amberAlert/30 text-amber-900 rounded-lg p-2.5 text-xs flex items-center justify-between gap-2">
                <span>{aiCompareError}</span>
                <button
                  type="button"
                  onClick={() => setAiCompareError(null)}
                  className="p-0.5 rounded hover:bg-amber-200/50"
                  aria-label="Cerrar error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Columna Izquierda: Lo que evocaste */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-ink uppercase tracking-wider">
                    Tu Evocación Libre (Memoria)
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                    {recallWordCount} palabras
                  </span>
                </div>

                <div className="text-xs font-serif leading-relaxed text-ink space-y-2.5 bg-paper p-3.5 rounded-lg border border-slate-200 min-h-[360px]">
                  <SafeRichTextView value={blankSheet.recallText} />

                  {aiCompareResult ? (
                    <div className="space-y-2 pt-2 border-t border-slate-200 font-sans">
                      <div className="bg-salviaLight/50 p-2 rounded text-[11px] text-salvia">
                        <strong>Aciertos clave:</strong>{' '}
                        {aiCompareResult.coveredConcepts.join(' · ')}
                      </div>
                      <div className="bg-amberLight/60 p-2 rounded text-[11px] text-amber-900 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amberAlert" />
                        <div>
                          <strong>Olvido detectado:</strong>{' '}
                          {aiCompareResult.missedConcepts.join(' · ')}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-200 font-sans space-y-2">
                      {localEvaluation.matchedTerms.length > 0 && (
                        <p className="text-[11px] text-salvia">
                          <strong>Conceptos evocados:</strong>{' '}
                          {localEvaluation.matchedTerms.join(', ')}
                        </p>
                      )}
                      {localEvaluation.missingHighlights.length > 0 && (
                        <div className="bg-amberLight/50 p-2 rounded text-amber-800 text-[11px] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amberAlert" />
                          <span>
                            <strong>Términos del tema maestro por reforzar:</strong>{' '}
                            {localEvaluation.missingHighlights.join(', ')}.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Columna Derecha: Tema Maestro Original o Contenido del JSON */}
              <div className="bg-white rounded-xl border-2 border-salvia/40 p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 gap-2 flex-wrap">
                  <span className="text-xs font-bold text-salvia uppercase tracking-wider flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-salvia shrink-0" />
                    <span>
                      {comparisonTarget.mode === 'json'
                        ? 'Contenido Base del JSON'
                        : 'Redacción en Espacio Tema'}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-salvia font-bold">
                    {masterWordCount} palabras
                  </span>
                </div>

                <div className="text-xs font-serif leading-relaxed text-ink space-y-2.5 bg-salviaLight/20 p-3.5 rounded-lg border border-salvia/30 min-h-[360px] flex flex-col justify-between">
                  <div className="space-y-2">
                    <p className="font-sans font-semibold text-ink">
                      Tema {activeTopic.number}: {activeTopic.title} ({activeTopic.normativaCode})
                    </p>
                    {comparisonTarget.mode === 'json' ? (
                      <div className="space-y-1.5 text-[12px] text-slate-700">
                        <strong className="text-salvia font-sans block">
                          Campo contenido del JSON (sin redacción propia previa en Cajas 1–4):
                        </strong>
                        <SafeRichTextView value={activeTopic.jsonContent ?? activeTopic.body} />
                      </div>
                    ) : (
                      <div className="space-y-2 text-[12px] text-slate-700">
                        <div>
                          <strong className="text-salvia font-sans block">Introducción fija (Caja 1):</strong>
                          <SafeRichTextView value={activeTopic.intro} />
                        </div>
                        <div>
                          <strong className="text-salvia font-sans block">Núcleo científico (Caja 2):</strong>
                          <SafeRichTextView value={activeTopic.body} />
                        </div>
                        <div>
                          <strong className="text-salvia font-sans block">Cierre Navarra (Caja 3):</strong>
                          <SafeRichTextView value={activeTopic.conclusion} />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-2.5 border-t border-salvia/30 flex flex-wrap justify-between items-center gap-2 text-[11px] font-sans">
                    <button
                      type="button"
                      onClick={handleMarkSessionCompleted}
                      disabled={sessionLogged}
                      className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                        sessionLogged
                          ? 'bg-salviaLight text-salvia border border-salvia/30'
                          : 'bg-salvia text-white hover:bg-emerald-800'
                      }`}
                    >
                      {sessionLogged ? '✓ Repaso sumado al Dashboard' : 'Registrar Repaso (+1)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveNow();
                        onGoToWorkspace(activeTopic.id);
                      }}
                      className="px-2.5 py-1 bg-slateBlue text-white rounded font-semibold hover:bg-blue-900 transition-colors"
                    >
                      Reforzar en Espacio de Trabajo →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Versión optimizada para impresión en papel o guardar como PDF */}
      <div className="hidden print-only-sheet font-serif text-sm leading-relaxed text-slate-900 space-y-4">
        <div className="border-b-2 border-slate-300 pb-2 flex justify-between items-baseline gap-4">
          <div>
            <h1 className="font-sans text-base font-bold text-slate-900">
              {blankSheet.titleText || `Tema ${activeTopic.number}: ${activeTopic.title}`}
            </h1>
            <p className="font-sans text-xs text-slate-600">
              Folio en Blanco (Evocación Activa) · {specialtyLabel}
            </p>
          </div>
          <div className="text-right font-sans text-xs text-slate-600">
            <div>{new Date().toLocaleDateString('es-ES')}</div>
            <div>{recallWordCount} palabras</div>
          </div>
        </div>

        <div className="pt-1">
          <SafeRichTextView value={blankSheet.recallText} />
        </div>

        {blankSheet.isComparing && (
          <div className="pt-3 border-t border-slate-300 font-sans text-xs text-slate-700">
            <strong>Índice de retención estimado:</strong> {displayedRetention}%
          </div>
        )}
      </div>
    </>
  );
};
