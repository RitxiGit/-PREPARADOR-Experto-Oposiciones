import React from 'react';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { DictationMode, SpeechRate } from '../utils/voiceEngine';

const SPEECH_RATES: SpeechRate[] = [1, 1.25, 1.5, 1.75];

interface AudioPlayerBarProps {
  status: 'idle' | 'playing' | 'paused';
  rate: SpeechRate;
  currentSegmentLabel: string;
  progressPercent: number;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onChangeRate: (rate: SpeechRate) => void;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  status,
  rate,
  currentSegmentLabel,
  progressPercent,
  onTogglePlayPause,
  onStop,
  onChangeRate,
}) => {
  if (status === 'idle') return null;

  return (
    <div
      role="region"
      aria-label="Reproductor de lectura en voz alta"
      className="bg-white rounded-xl border-2 border-slateBlue/35 p-3 sm:p-3.5 shadow-sm space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slateBlueLight text-slateBlue flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slateBlue">
              <span>
                {status === 'playing' ? 'Leyendo en voz alta (es-ES)' : 'Lectura en pausa'}
              </span>
              <span className="font-mono tabular-nums text-inkMuted">· {progressPercent}%</span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-ink truncate" title={currentSegmentLabel}>
              {currentSegmentLabel || 'Preparando lectura...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePlayPause}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-slateBlue hover:bg-blue-900 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            {status === 'playing' ? (
              <>
                <Pause className="w-4 h-4 shrink-0" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 shrink-0" />
                <span>Reanudar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStop}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-paperDark hover:bg-red-50 border border-slate-300 hover:border-red-300 text-ink hover:text-red-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 shrink-0" />
            <span>Detener</span>
          </button>

          <div
            className="flex items-center bg-paperDark p-1 rounded-lg border border-slate-200 gap-0.5"
            role="group"
            aria-label="Velocidad de lectura"
          >
            {SPEECH_RATES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRate(r)}
                className={`min-h-[36px] sm:min-h-[28px] px-2 py-1 rounded text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  rate === r
                    ? 'bg-white text-slateBlue shadow-xs border border-slateBlue/25'
                    : 'text-inkMuted hover:text-ink'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
        <div
          className="bg-slateBlue h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
        />
      </div>
    </div>
  );
};

interface DictationStatusBarProps {
  isListening: boolean;
  isPolishingAi: boolean;
  activeTargetLabel: string;
  dictationMode: DictationMode;
  liveTranscript: string;
  dictationError: string | null;
  hasRawFallback: boolean;
  onChangeMode: (mode: DictationMode) => void;
  onStop: () => void;
  onInsertRawFallback: () => void;
  onDismissError: () => void;
}

export const DictationStatusBar: React.FC<DictationStatusBarProps> = ({
  isListening,
  isPolishingAi,
  activeTargetLabel,
  dictationMode,
  liveTranscript,
  dictationError,
  hasRawFallback,
  onChangeMode,
  onStop,
  onInsertRawFallback,
  onDismissError,
}) => {
  if (!isListening && !isPolishingAi && !dictationError) return null;

  return (
    <div className="space-y-2">
      {(isListening || isPolishingAi) && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border-2 p-3 sm:p-3.5 shadow-sm space-y-2 ${
            isListening
              ? 'border-red-400/70 bg-red-50/75'
              : 'border-slateBlue/40 bg-slateBlueLight/40'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {isListening ? (
                <span className="inline-flex items-center gap-2 text-xs font-bold text-red-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
                  <span>Escuchando (es-ES) · {activeTargetLabel}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-xs font-bold text-slateBlue">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Redactando dictado en prosa académica con IA...</span>
                </span>
              )}
            </div>

            {isListening && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeMode('direct')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      dictationMode === 'direct'
                        ? 'bg-slateBlue text-white'
                        : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    Dictado directo
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('ai')}
                    className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                      dictationMode === 'ai'
                        ? 'bg-slateBlue text-white'
                        : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Redactar con IA</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onStop}
                  className="min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5 shrink-0" />
                  <span>{dictationMode === 'ai' ? 'Detener y redactar IA' : 'Detener dictado'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white/90 border border-slate-200 rounded-lg px-3 py-2 text-xs text-ink min-h-[38px] leading-relaxed">
            {liveTranscript ? (
              <span>{liveTranscript}</span>
            ) : (
              <span className="text-inkMuted italic">
                Habla con naturalidad en español; el micrófono continúa tras las pausas...
              </span>
            )}
          </div>
        </div>
      )}

      {dictationError && (
        <div className="bg-amberLight border border-amberAlert/45 text-amber-950 rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Aviso de voz:</strong> {dictationError}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {hasRawFallback && (
              <button
                type="button"
                onClick={onInsertRawFallback}
                className="px-2.5 py-1 rounded-md bg-white border border-amber-400 text-amber-950 font-semibold hover:bg-amber-50 cursor-pointer"
              >
                Insertar texto dictado directo
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="p-1 rounded hover:bg-amber-200/50 cursor-pointer"
              aria-label="Cerrar aviso de voz"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface MobileVoiceDockProps {
  isListening: boolean;
  isPolishingAi: boolean;
  activeMicLabel: string;
  dictationMode: DictationMode;
  audioStatus: 'idle' | 'playing' | 'paused';
  audioRate: SpeechRate;
  onToggleMic: () => void;
  onToggleDictationMode: () => void;
  onToggleAudio: () => void;
  onStopAudio: () => void;
  onCycleRate: () => void;
}

export const MobileVoiceDock: React.FC<MobileVoiceDockProps> = ({
  isListening,
  isPolishingAi,
  activeMicLabel,
  dictationMode,
  audioStatus,
  audioRate,
  onToggleMic,
  onToggleDictationMode,
  onToggleAudio,
  onStopAudio,
  onCycleRate,
}) => {
  return (
    <div
      role="region"
      aria-label="Barra móvil de voz y lectura"
      className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.10)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center gap-2">
        {/* Botón grande de Micrófono (pulgar izquierdo) */}
        <button
          type="button"
          disabled={isPolishingAi}
          onClick={onToggleMic}
          className={`flex-1 min-h-[48px] px-3 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-70 ${
            isListening
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-paperDark text-ink border border-slate-300 hover:bg-slate-200'
          }`}
        >
          {isPolishingAi ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-slateBlue" />
          ) : isListening ? (
            <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse shrink-0" />
          ) : (
            <Mic className="w-4 h-4 text-slateBlue shrink-0" />
          )}
          <div className="text-left min-w-0 leading-tight">
            <span className="block truncate">
              {isPolishingAi
                ? 'Redactando...'
                : isListening
                  ? 'Detener voz'
                  : 'Dictar voz'}
            </span>
            <span
              className={`block text-[10px] font-normal truncate ${
                isListening ? 'text-red-100' : 'text-inkMuted'
              }`}
            >
              {activeMicLabel} · {dictationMode === 'ai' ? 'IA' : 'Directo'}
            </span>
          </div>
        </button>

        {/* Selector rápido de modo de dictado si no está en audio activo */}
        {audioStatus === 'idle' && (
          <button
            type="button"
            onClick={onToggleDictationMode}
            title="Alternar entre dictado directo y redacción académica con IA"
            aria-label={`Modo actual: ${dictationMode === 'ai' ? 'IA académica' : 'Directo'}. Toca para cambiar`}
            className={`min-h-[48px] min-w-[48px] px-2.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer ${
              dictationMode === 'ai'
                ? 'bg-slateBlueLight border-slateBlue/35 text-slateBlue'
                : 'bg-white border-slate-300 text-inkMuted'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{dictationMode === 'ai' ? 'IA' : 'Dir.'}</span>
          </button>
        )}

        {/* Botón grande de Escuchar / Pausar (pulgar derecho) */}
        <button
          type="button"
          onClick={onToggleAudio}
          className={`flex-1 min-h-[48px] px-3 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer ${
            audioStatus === 'playing'
              ? 'bg-salvia text-white hover:bg-emerald-800'
              : audioStatus === 'paused'
                ? 'bg-amberAlert text-white hover:bg-amber-600'
                : 'bg-slateBlue text-white hover:bg-blue-900'
          }`}
        >
          {audioStatus === 'playing' ? (
            <Pause className="w-4 h-4 shrink-0" />
          ) : audioStatus === 'paused' ? (
            <Play className="w-4 h-4 shrink-0" />
          ) : (
            <Headphones className="w-4 h-4 shrink-0" />
          )}
          <span className="truncate">
            {audioStatus === 'playing'
              ? 'Pausar audio'
              : audioStatus === 'paused'
                ? 'Reanudar'
                : 'Escuchar'}
          </span>
        </button>

        {/* Controles compactos extra cuando el reproductor está activo */}
        {audioStatus !== 'idle' && (
          <>
            <button
              type="button"
              onClick={onCycleRate}
              aria-label={`Velocidad de lectura ${audioRate}x`}
              className="min-h-[48px] min-w-[48px] px-2 rounded-xl bg-paperDark border border-slate-300 text-slateBlue font-mono text-xs font-bold flex items-center justify-center shrink-0 cursor-pointer"
            >
              {audioRate}x
            </button>
            <button
              type="button"
              onClick={onStopAudio}
              aria-label="Detener lectura en voz alta"
              className="min-h-[48px] min-w-[48px] rounded-xl bg-white border border-slate-300 text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Square className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
