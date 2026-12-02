import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Mantiene la pantalla encendida mediante la Wake Lock API mientras haya
 * dictado o lectura en voz alta activa, con respaldo seguro si el navegador
 * no lo soporta.
 */
export function useWakeLock(active: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [isSupported] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    return Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock?.request);
  });
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const releaseLock = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      setIsLocked(false);
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Respaldo seguro si ya fue liberado por el sistema
        }
      }
    };

    const acquireLock = async () => {
      if (!active || cancelled || typeof navigator === 'undefined') return;
      const wakeApi = (navigator as unknown as NavigatorWithWakeLock).wakeLock;
      if (!wakeApi?.request) return;

      try {
        if (sentinelRef.current && !sentinelRef.current.released) return;
        const sentinel = await wakeApi.request('screen');
        if (cancelled) {
          await sentinel.release().catch(() => undefined);
          return;
        }
        sentinelRef.current = sentinel;
        setIsLocked(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled) {
            sentinelRef.current = null;
            setIsLocked(false);
          }
        });
      } catch {
        // Respaldo seguro: algunos dispositivos en ahorro de batería o iframes bloquean WakeLock
        setIsLocked(false);
      }
    };

    if (active) {
      void acquireLock();
    } else {
      void releaseLock();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        void acquireLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseLock();
    };
  }, [active]);

  return { isSupported, isLocked };
}
