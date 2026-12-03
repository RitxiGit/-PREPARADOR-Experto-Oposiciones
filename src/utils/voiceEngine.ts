import { useCallback, useEffect, useRef, useState } from 'react';
import { polishDictationWithAi } from './pdfSummarize';

export type DictationMode = 'direct' | 'ai';
export type SpeechRate = 1 | 1.25 | 1.5 | 1.75;

export interface SpeechSegment {
  id: string;
  label: string;
  text: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function joinSegmentsWithSpacing(a: string, b: string): string {
  const left = a.trim();
  const right = b.trim();
  if (!left) return right;
  if (!right) return left;
  if (/^[,.;:!?)]/.test(right)) return `${left}${right}`;
  return `${left} ${right}`;
}

export function appendDictatedContentToEditorValue(
  currentValue: string,
  addition: string,
  additionIsHtml = false
): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return currentValue;

  const existing = currentValue ?? '';
  const hasHtml = /<\/?(p|div|h1|h2|h3|ul|ol|li|strong|em|br)\b/i.test(existing);

  if (additionIsHtml) {
    const wrapped = /<\/?(p|h1|h2|h3|ul|ol|div)\b/i.test(cleanAdd)
      ? cleanAdd
      : `<p>${cleanAdd}</p>`;
    if (!existing.trim()) return wrapped;
    return hasHtml ? `${existing}${wrapped}` : `<p>${existing.trim()}</p>${wrapped}`;
  }

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  if (!existing.trim()) {
    return `<p>${escapeHtml(cleanAdd)}</p>`;
  }

  if (hasHtml) {
    const trimmedEnd = existing.trimEnd();
    if (trimmedEnd.endsWith('</p>')) {
      const inner = trimmedEnd.slice(0, -4);
      const needsSpace = inner.length > 0 && !inner.endsWith('>') && !/\s$/.test(inner);
      return `${inner}${needsSpace ? ' ' : ''}${escapeHtml(cleanAdd)}</p>`;
    }
    return `${existing}<p>${escapeHtml(cleanAdd)}</p>`;
  }

  return joinSegmentsWithSpacing(existing, cleanAdd);
}

export interface StartDictationOptions {
  targetId: string;
  targetLabel: string;
  mode: DictationMode;
  topicContext?: {
    topicNumber?: string;
    topicTitle?: string;
    block?: string;
  };
  onAppendText: (text: string, isHtml: boolean) => void;
}

export function useSpeechDictation() {
  const [isSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionConstructor()));
  const [isListening, setIsListening] = useState(false);
  const [isPolishingAi, setIsPolishingAi] = useState(false);
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);
  const [activeTargetLabel, setActiveTargetLabel] = useState<string>('');
  const [dictationMode, setDictationMode] = useState<DictationMode>('ai');
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [dictationError, setDictationError] = useState<string | null>(null);
  const [pendingRawFallback, setPendingRawFallback] = useState<{
    targetId: string;
    rawText: string;
    onAppend: (text: string, isHtml: boolean) => void;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const activeOptionsRef = useRef<StartDictationOptions | null>(null);

  // Acumulado de frases ya consolidadas entre reinicios móviles
  const committedAcrossRestartsRef = useRef<string>('');
  // Texto final consolidado dentro de la sesión SpeechRecognition actual
  const currentSessionFinalRef = useRef<string>('');
  // Texto provisional (interim) dentro de la sesión SpeechRecognition actual
  const currentSessionInterimRef = useRef<string>('');
  // Qué parte de currentSessionFinalRef ya fue insertada en modo directo
  const flushedInCurrentSessionRef = useRef<string>('');

  const clearRestartTimer = () => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const cleanupRecognitionInstance = () => {
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
      recognitionRef.current = null;
    }
  };

  const spawnRecognitionSession = useCallback(() => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor || !shouldKeepListeningRef.current) return;

    cleanupRecognitionInstance();

    const rec = new Ctor();
    rec.lang = 'es-ES';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    currentSessionFinalRef.current = '';
    currentSessionInterimRef.current = '';
    flushedInCurrentSessionRef.current = '';

    rec.onstart = () => {
      currentSessionFinalRef.current = '';
      currentSessionInterimRef.current = '';
      flushedInCurrentSessionRef.current = '';
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let sessionFinal = '';
      let sessionInterim = '';

      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const txt = res[0]?.transcript ?? '';
        if (!txt) continue;
        if (res.isFinal) {
          sessionFinal = joinSegmentsWithSpacing(sessionFinal, txt);
        } else {
          sessionInterim = joinSegmentsWithSpacing(sessionInterim, txt);
        }
      }

      currentSessionFinalRef.current = sessionFinal;
      currentSessionInterimRef.current = sessionInterim;

      const combinedLive = joinSegmentsWithSpacing(
        committedAcrossRestartsRef.current,
        joinSegmentsWithSpacing(sessionFinal, sessionInterim)
      );
      setLiveTranscript(combinedLive);

      const opts = activeOptionsRef.current;
      if (opts && opts.mode === 'direct' && sessionFinal) {
        const prevFlushed = flushedInCurrentSessionRef.current;
        if (sessionFinal.length > prevFlushed.length && sessionFinal.startsWith(prevFlushed)) {
          const delta = sessionFinal.slice(prevFlushed.length).trim();
          if (delta) {
            opts.onAppendText(delta, false);
            flushedInCurrentSessionRef.current = sessionFinal;
          }
        }
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const errCode = event?.error || 'unknown';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        shouldKeepListeningRef.current = false;
        setIsListening(false);
        setActiveTargetId(null);
        setDictationError(
          'Permiso de micrófono denegado. Habilita el micrófono en los ajustes de tu navegador.'
        );
        cleanupRecognitionInstance();
        return;
      }
      if (errCode === 'audio-capture') {
        shouldKeepListeningRef.current = false;
        setIsListening(false);
        setActiveTargetId(null);
        setDictationError('No se detectó ningún micrófono disponible en el dispositivo.');
        cleanupRecognitionInstance();
      }
      // En móviles Android/iOS, 'no-speech', 'network' o 'aborted' disparan onend: dejamos que autoreinicie.
    };

    rec.onend = () => {
      const opts = activeOptionsRef.current;
      const leftoverFinal = currentSessionFinalRef.current;

      if (opts && opts.mode === 'direct' && leftoverFinal) {
        const prevFlushed = flushedInCurrentSessionRef.current;
        if (leftoverFinal !== prevFlushed) {
          const delta = leftoverFinal.startsWith(prevFlushed)
            ? leftoverFinal.slice(prevFlushed.length).trim()
            : leftoverFinal.trim();
          if (delta) {
            opts.onAppendText(delta, false);
          }
        }
      }

      if (leftoverFinal) {
        committedAcrossRestartsRef.current = joinSegmentsWithSpacing(
          committedAcrossRestartsRef.current,
          leftoverFinal
        );
      }

      currentSessionFinalRef.current = '';
      flushedInCurrentSessionRef.current = '';

      if (shouldKeepListeningRef.current) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          if (shouldKeepListeningRef.current) {
            spawnRecognitionSession();
          }
        }, 140);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // Si el navegador aún está cerrando la instancia anterior, reintentar suavemente
      if (shouldKeepListeningRef.current) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          if (shouldKeepListeningRef.current) {
            spawnRecognitionSession();
          }
        }, 250);
      }
    }
  }, []);

  const stopDictation = useCallback(async () => {
    shouldKeepListeningRef.current = false;
    clearRestartTimer();

    const opts = activeOptionsRef.current;
    const finalPart = currentSessionFinalRef.current;
    const interimPart = currentSessionInterimRef.current;

    cleanupRecognitionInstance();
    setIsListening(false);

    let fullText = committedAcrossRestartsRef.current;
    if (finalPart) {
      fullText = joinSegmentsWithSpacing(fullText, finalPart);
    }
    if (interimPart) {
      fullText = joinSegmentsWithSpacing(fullText, interimPart);
    }

    if (opts && opts.mode === 'direct') {
      const prevFlushed = flushedInCurrentSessionRef.current;
      const remainingFinal =
        finalPart && finalPart.startsWith(prevFlushed)
          ? finalPart.slice(prevFlushed.length).trim()
          : finalPart.trim();
      const tailToFlush = joinSegmentsWithSpacing(remainingFinal, interimPart);
      if (tailToFlush) {
        opts.onAppendText(tailToFlush, false);
      }
      setActiveTargetId(null);
      setLiveTranscript('');
      committedAcrossRestartsRef.current = '';
      currentSessionFinalRef.current = '';
      currentSessionInterimRef.current = '';
      flushedInCurrentSessionRef.current = '';
      return;
    }

    if (opts && opts.mode === 'ai' && fullText.trim()) {
      setIsPolishingAi(true);
      setDictationError(null);
      try {
        const res = await polishDictationWithAi({
          rawText: fullText.trim(),
          contextLabel: opts.targetLabel,
          topicNumber: opts.topicContext?.topicNumber,
          topicTitle: opts.topicContext?.topicTitle,
          block: opts.topicContext?.block,
          asHtml: true,
        });
        opts.onAppendText(res.polishedText, true);
        setPendingRawFallback(null);
      } catch (err: unknown) {
        setDictationError(
          err instanceof Error
            ? err.message
            : 'No se pudo pulir el dictado con IA. Puedes insertar el texto en bruto.'
        );
        setPendingRawFallback({
          targetId: opts.targetId,
          rawText: fullText.trim(),
          onAppend: opts.onAppendText,
        });
      } finally {
        setIsPolishingAi(false);
        setActiveTargetId(null);
        setLiveTranscript('');
      }
    } else {
      setActiveTargetId(null);
      setLiveTranscript('');
    }

    committedAcrossRestartsRef.current = '';
    currentSessionFinalRef.current = '';
    currentSessionInterimRef.current = '';
    flushedInCurrentSessionRef.current = '';
  }, []);

  const startDictation = useCallback(
    (options: StartDictationOptions) => {
      if (!isSupported) {
        setDictationError(
          'Tu navegador no soporta dictado por voz (SpeechRecognition). Prueba Chrome o Safari actualizado.'
        );
        return;
      }

      // Si ya estamos escuchando este mismo objetivo, detener
      if (shouldKeepListeningRef.current && activeOptionsRef.current?.targetId === options.targetId) {
        void stopDictation();
        return;
      }

      // Si estábamos escuchando otro objetivo, detener primero
      if (shouldKeepListeningRef.current) {
        shouldKeepListeningRef.current = false;
        clearRestartTimer();
        cleanupRecognitionInstance();
      }

      setDictationError(null);
      setPendingRawFallback(null);
      setDictationMode(options.mode);
      setActiveTargetId(options.targetId);
      setActiveTargetLabel(options.targetLabel);
      setLiveTranscript('');

      committedAcrossRestartsRef.current = '';
      currentSessionFinalRef.current = '';
      currentSessionInterimRef.current = '';
      flushedInCurrentSessionRef.current = '';

      activeOptionsRef.current = options;
      shouldKeepListeningRef.current = true;
      setIsListening(true);
      spawnRecognitionSession();
    },
    [isSupported, spawnRecognitionSession, stopDictation]
  );

  const updateMode = useCallback((mode: DictationMode) => {
    setDictationMode(mode);
    if (activeOptionsRef.current) {
      activeOptionsRef.current.mode = mode;
    }
  }, []);

  const insertRawFallback = useCallback(() => {
    if (!pendingRawFallback) return;
    pendingRawFallback.onAppend(pendingRawFallback.rawText, false);
    setPendingRawFallback(null);
    setDictationError(null);
  }, [pendingRawFallback]);

  const dismissError = useCallback(() => {
    setDictationError(null);
    setPendingRawFallback(null);
  }, []);

  useEffect(() => {
    if (!dictationError) return;
    const timer = window.setTimeout(() => {
      setDictationError(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [dictationError]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      clearRestartTimer();
      cleanupRecognitionInstance();
    };
  }, []);

  return {
    isSupported,
    isListening,
    isPolishingAi,
    activeTargetId,
    activeTargetLabel,
    dictationMode,
    setDictationMode: updateMode,
    liveTranscript,
    dictationError,
    pendingRawFallback,
    startDictation,
    stopDictation,
    insertRawFallback,
    dismissError,
  };
}

interface AudioChunk {
  segmentIndex: number;
  segmentId: string;
  segmentLabel: string;
  text: string;
}

function splitTextIntoSpeechChunks(text: string, maxLen = 200): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences = clean.split(/(?<=[.!?;:])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  const pushWrapped = (piece: string) => {
    let remaining = piece.trim();
    while (remaining.length > maxLen) {
      let cut = remaining.lastIndexOf(',', maxLen);
      if (cut < maxLen * 0.4) {
        cut = remaining.lastIndexOf(' ', maxLen);
      }
      if (cut <= 0) cut = maxLen;
      chunks.push(remaining.slice(0, cut + 1).trim());
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) chunks.push(remaining);
  };

  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((buffer ? `${buffer} ${trimmed}` : trimmed).length <= maxLen) {
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = '';
      if (trimmed.length > maxLen) {
        pushWrapped(trimmed);
      } else {
        buffer = trimmed;
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function pickSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exactEsEs = voices.find(
    (v) => v.lang.toLowerCase() === 'es-es' && v.localService
  );
  if (exactEsEs) return exactEsEs;

  const anyEsEs = voices.find((v) => v.lang.toLowerCase().startsWith('es-es'));
  if (anyEsEs) return anyEsEs;

  const anyEs = voices.find((v) => v.lang.toLowerCase().startsWith('es'));
  return anyEs ?? null;
}

export function useSpeechReader() {
  const [isSupported] = useState<boolean>(() =>
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  );
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [rate, setRateState] = useState<SpeechRate>(1);
  const [currentSegmentId, setCurrentSegmentId] = useState<string | null>(null);
  const [currentSegmentLabel, setCurrentSegmentLabel] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  const chunksRef = useRef<AudioChunk[]>([]);
  const chunkIndexRef = useRef<number>(0);
  const playbackTokenRef = useRef<number>(0);
  const rateRef = useRef<SpeechRate>(1);
  const statusRef = useRef<'idle' | 'playing' | 'paused'>('idle');

  useEffect(() => {
    if (!isSupported) return;
    // Pre-cargar voces en navegadores Chromium/Safari
    window.speechSynthesis.getVoices();
    const onVoices = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    };
  }, [isSupported]);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    statusRef.current = 'idle';
    chunksRef.current = [];
    chunkIndexRef.current = 0;
    setStatus('idle');
    setCurrentSegmentId(null);
    setCurrentSegmentLabel('');
    setProgressPercent(0);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const speakChunkAt = useCallback((idx: number, token: number) => {
    if (token !== playbackTokenRef.current || statusRef.current !== 'playing') return;
    const chunks = chunksRef.current;
    if (idx >= chunks.length) {
      statusRef.current = 'idle';
      setStatus('idle');
      setCurrentSegmentId(null);
      setCurrentSegmentLabel('');
      setProgressPercent(100);
      return;
    }

    chunkIndexRef.current = idx;
    const chunk = chunks[idx];
    setCurrentSegmentId(chunk.segmentId);
    setCurrentSegmentLabel(chunk.segmentLabel);
    setProgressPercent(Math.round(((idx + 1) / chunks.length) * 100));

    const utterance = new SpeechSynthesisUtterance(chunk.text);
    utterance.lang = 'es-ES';
    utterance.rate = rateRef.current;
    const voice = pickSpanishVoice();
    if (voice) utterance.voice = voice;

    utterance.onend = () => {
      if (token !== playbackTokenRef.current || statusRef.current !== 'playing') return;
      speakChunkAt(idx + 1, token);
    };

    utterance.onerror = () => {
      if (token !== playbackTokenRef.current || statusRef.current !== 'playing') return;
      // Continuar con el siguiente fragmento si un fragmento puntual falla
      speakChunkAt(idx + 1, token);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      statusRef.current = 'idle';
      setStatus('idle');
    }
  }, []);

  const playSegments = useCallback(
    (segments: SpeechSegment[]) => {
      if (!isSupported) return;

      const builtChunks: AudioChunk[] = [];
      segments.forEach((seg, segIdx) => {
        const parts = splitTextIntoSpeechChunks(seg.text);
        for (const p of parts) {
          builtChunks.push({
            segmentIndex: segIdx,
            segmentId: seg.id,
            segmentLabel: seg.label,
            text: p,
          });
        }
      });

      if (builtChunks.length === 0) return;

      playbackTokenRef.current += 1;
      const nextToken = playbackTokenRef.current;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      chunksRef.current = builtChunks;
      chunkIndexRef.current = 0;
      statusRef.current = 'playing';
      setStatus('playing');
      speakChunkAt(0, nextToken);
    },
    [isSupported, speakChunkAt]
  );

  const pause = useCallback(() => {
    if (!isSupported || statusRef.current !== 'playing') return;
    playbackTokenRef.current += 1;
    statusRef.current = 'paused';
    setStatus('paused');
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }, [isSupported]);

  const resume = useCallback(() => {
    if (!isSupported || statusRef.current !== 'paused') return;
    if (chunksRef.current.length === 0) return;
    playbackTokenRef.current += 1;
    const nextToken = playbackTokenRef.current;
    statusRef.current = 'playing';
    setStatus('playing');
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    speakChunkAt(chunkIndexRef.current, nextToken);
  }, [isSupported, speakChunkAt]);

  const togglePlayPause = useCallback(() => {
    if (statusRef.current === 'playing') {
      pause();
    } else if (statusRef.current === 'paused') {
      resume();
    }
  }, [pause, resume]);

  const setRate = useCallback(
    (nextRate: SpeechRate) => {
      rateRef.current = nextRate;
      setRateState(nextRate);
      if (statusRef.current === 'playing' && chunksRef.current.length > 0) {
        playbackTokenRef.current += 1;
        const nextToken = playbackTokenRef.current;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        speakChunkAt(chunkIndexRef.current, nextToken);
      }
    },
    [speakChunkAt]
  );

  useEffect(() => {
    return () => {
      playbackTokenRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return {
    isSupported,
    status,
    rate,
    currentSegmentId,
    currentSegmentLabel,
    progressPercent,
    playSegments,
    pause,
    resume,
    togglePlayPause,
    stop,
    setRate,
  };
}
