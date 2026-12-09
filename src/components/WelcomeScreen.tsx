import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Database,
  Loader2,
  LogIn,
  LogOut,
  Scale,
  TrendingUp,
} from 'lucide-react';

export interface WelcomeUserInfo {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL?: string | null;
}

interface WelcomeScreenProps {
  authReady: boolean;
  user: WelcomeUserInfo | null;
  isLoggingIn: boolean;
  isLoadingWorkspace: boolean;
  authError: string | null;
  assignedTopicsCount: number;
  specialtyLabel: string;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onEnterWorkspace: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  authReady,
  user,
  isLoggingIn,
  isLoadingWorkspace,
  authError,
  assignedTopicsCount,
  specialtyLabel,
  onGoogleLogin,
  onLogout,
  onEnterWorkspace,
}) => {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1E293B] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-7 space-y-5">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="./logoEdu.png"
              alt="Logo OpoNavarra"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-lg tracking-tight text-ink">OpoNavarra</span>
              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-inkMuted">
                Studio
              </span>
            </div>
            <p className="text-xs text-inkMuted mt-0.5">
              {specialtyLabel} · Cuaderno Estratégico de Oposiciones
            </p>
          </div>
        </div>

        {/* Qué supone OpoNavarra */}
        <div className="border-t border-slate-200 pt-4 space-y-2">
          <h1 className="text-base sm:text-lg font-bold text-ink tracking-tight">
            ¿Qué es OpoNavarra?
          </h1>
          <p className="text-xs text-inkMuted leading-relaxed">
            OpoNavarra es tu espacio personal de preparación para las oposiciones docentes en Navarra. Reúne en un solo cuaderno el cálculo real de probabilidades ante el tribunal, la planificación por sinergias 2×1, la redacción modular alineada con la normativa foral vigente y el entrenamiento cronometrado en Folio en Blanco.
          </p>

          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-ink">
            <div className="flex items-center gap-1.5 bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-salvia shrink-0" />
              <span className="truncate font-medium">Probabilidad y Punto Dulce</span>
            </div>
            <div className="flex items-center gap-1.5 bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span className="truncate font-medium">Tandas y Sinergias 2×1</span>
            </div>
            <div className="flex items-center gap-1.5 bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5">
              <Scale className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span className="truncate font-medium">Normativa Foral Navarra</span>
            </div>
            <div className="flex items-center gap-1.5 bg-paper rounded-lg border border-slate-200/80 px-2.5 py-1.5">
              <BookOpen className="w-3.5 h-3.5 text-salvia shrink-0" />
              <span className="truncate font-medium">Redacción y Folio en Blanco</span>
            </div>
          </div>
        </div>

        {/* Acceso con Base de Datos */}
        <div className="border-t border-slate-200 pt-4 space-y-3">
          {!authReady || isLoadingWorkspace ? (
            <div className="p-3 rounded-xl bg-paper border border-slate-200 flex items-center justify-center gap-2 text-xs text-slateBlue font-semibold">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                {isLoadingWorkspace
                  ? 'Cargando tu temario desde la base de datos...'
                  : 'Comprobando sesión...'}
              </span>
            </div>
          ) : user ? (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-salviaLight/45 border border-salvia/30 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Usuario'}
                      className="w-9 h-9 rounded-full border border-salvia/40 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-salvia text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'O').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-bold text-ink truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 text-salvia shrink-0" />
                      <span className="truncate">
                        {user.displayName || user.email || 'Usuario conectado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-inkMuted truncate">{user.email}</p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-salvia bg-white px-2 py-0.5 rounded border border-salvia/30 shrink-0">
                  <Database className="w-3 h-3" />
                  <span>{assignedTopicsCount} temas</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="flex-1 py-2 px-4 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <span>Entrar a mi temario</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="py-2 px-3 bg-white hover:bg-slate-50 text-inkMuted hover:text-ink border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={onGoogleLogin}
                className="w-full py-2.5 px-4 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isLoggingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <LogIn className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isLoggingIn ? 'Iniciando sesión...' : 'Iniciar sesión con Google'}
                </span>
              </button>

              <p className="text-[11px] text-inkMuted text-center leading-snug">
                Al identificarte se cargará automáticamente el temario, notas y progreso asignado a tu usuario en la base de datos.
              </p>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="text-[11px] font-semibold text-slateBlue hover:underline cursor-pointer"
                >
                  Continuar en modo local sin iniciar sesión →
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 font-medium">
              {authError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
