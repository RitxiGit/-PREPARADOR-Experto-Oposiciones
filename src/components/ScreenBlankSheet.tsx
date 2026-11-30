import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import type { AiCompareResult, BlankSheetSession, TopicItem } from '../types';
import { countWords, evaluateRecallLocally } from '../utils/probability';
import { RichTextEditor, SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';

interface ScreenBlankSheetProps {
  blankSheet: BlankSheetSession;
  topics: TopicItem[];
  onUpdateBlankSheet: (patch: Partial<BlankSheetSession>) => void;
  onSaveNow: () => void;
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
  onUpdateBlankSheet,
  onSaveNow,
  onSwitchBlankSheetTopic,
  onCompleteReviewSession,
  onGoToWorkspace,
}) => {
  const [aiCompareLoading, setAiCompareLoading] = useState(false);
  const [aiCompareError, setAiCompareError] = useState<string | null>(null);
  const [aiCompareResult, setAiCompareResult] = useState<AiCompareResult | null>(null);
  const [sessionLogged, setSessionLogged] = useState(false);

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
  const masterPlainText = `${stripHtmlToPlainText(activeTopic.intro)}\n${stripHtmlToPlainText(activeTopic.body)}\n${stripHtmlToPlainText(activeTopic.conclusion)}`;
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
      const response = await fetch('/api/gemini/compare-recall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicNumber: activeTopic.number,
          topicTitle: activeTopic.title,
          recallText: stripHtmlToPlainText(blankSheet.recallText),
          masterText: masterPlainText,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Error al analizar la evocación con IA.');
      }
      setAiCompareResult(data as AiCompareResult);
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
    }
  };

  return (
    <section className="space-y-4">
      {/* Barra Superior Minimalista de Concentración */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            className="text-xs text-inkMuted bg-paper border border-slate-200 rounded-md px-2 py-1 max-w-xs truncate focus:outline-none focus:border-slateBlue"
          >
            {topics
              .filter((t) => t.selected)
              .map((t) => (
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
              className="w-full text-base font-bold text-ink border-b border-slate-200 focus:border-slateBlue focus:outline-none pb-1.5 font-serif"
            />
            <RichTextEditor
              id={`blank-sheet-editor-${blankSheet.topicId}`}
              value={blankSheet.recallText}
              onChange={(nextVal) => onUpdateBlankSheet({ recallText: nextVal })}
              onSave={onSaveNow}
              minHeightClass="min-h-[320px]"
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
                Compara lo que evocaste de memoria (izquierda) frente al tema maestro redactado (derecha).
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
            <div className="bg-amberLight border border-amberAlert/30 text-amber-900 rounded-lg p-2.5 text-xs">
              {aiCompareError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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

              <div className="text-xs font-serif leading-relaxed text-ink space-y-2.5 bg-paper p-3 rounded-lg border border-slate-200 min-h-[280px]">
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

            {/* Columna Derecha: Tema Maestro Original */}
            <div className="bg-white rounded-xl border-2 border-salvia/40 p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-salvia uppercase tracking-wider flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-salvia" />
                  <span>Tema Maestro OpoNavarra</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-salvia font-bold">
                  {masterWordCount} palabras
                </span>
              </div>

              <div className="text-xs font-serif leading-relaxed text-ink space-y-2.5 bg-salviaLight/20 p-3 rounded-lg border border-salvia/30 min-h-[280px] flex flex-col justify-between">
                <div className="space-y-2">
                  <p className="font-sans font-semibold text-ink">
                    Estructura completa de referencia ({activeTopic.normativaCode}):
                  </p>
                  <div className="space-y-2 text-[12px] text-slate-700">
                    <div>
                      <strong className="text-salvia font-sans block">Introducción fija:</strong>
                      <SafeRichTextView value={activeTopic.intro} />
                    </div>
                    <div>
                      <strong className="text-salvia font-sans block">Núcleo científico:</strong>
                      <SafeRichTextView value={activeTopic.body} />
                    </div>
                    <div>
                      <strong className="text-salvia font-sans block">Cierre Navarra:</strong>
                      <SafeRichTextView value={activeTopic.conclusion} />
                    </div>
                  </div>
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
  );
};
