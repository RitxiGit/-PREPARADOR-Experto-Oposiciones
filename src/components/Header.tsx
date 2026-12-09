import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  Home,
  LogIn,
  LogOut,
  Maximize2,
  RotateCcw,
  Type,
  Upload,
} from 'lucide-react';
import type { DisplayScaleSize, ScreenId, SpecialtyId } from '../types';
import type { WelcomeUserInfo } from './WelcomeScreen';

interface HeaderProps {
  activeScreen: ScreenId;
  specialty: SpecialtyId;
  textSize: DisplayScaleSize;
  viewSize: DisplayScaleSize;
  currentUser: WelcomeUserInfo | null;
  isCloudSyncing?: boolean;
  onOpenInicio: () => void;
  onLogout: () => void;
  onSelectScreen: (screen: ScreenId) => void;
  onChangeTextSize: (size: DisplayScaleSize) => void;
  onChangeViewSize: (size: DisplayScaleSize) => void;
  onResetWorkspace: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

const SCALE_OPTIONS: Array<{ value: DisplayScaleSize; label: string; desc: string }> = [
  { value: 'M', label: 'M', desc: 'Estándar / Compacta' },
  { value: 'L', label: 'L', desc: 'Grande / Amplia' },
  { value: 'XL', label: 'XL', desc: 'Muy grande / Pantalla completa' },
];

const SCREEN_TABS: Array<{ id: ScreenId; label: string }> = [
  { id: 1, label: '1. Diagnóstico' },
  { id: 2, label: '2. Planificador' },
  { id: 3, label: '3. Dashboard' },
  { id: 4, label: '4. Espacio Tema' },
  { id: 5, label: '5. Folio en Blanco' },
];

export const Header: React.FC<HeaderProps> = ({
  activeScreen,
  textSize,
  viewSize,
  currentUser,
  isCloudSyncing,
  onOpenInicio,
  onLogout,
  onSelectScreen,
  onChangeTextSize,
  onChangeViewSize,
  onResetWorkspace,
  onExportJson,
  onImportJson,
}) => {
  const containerMaxWidthClass =
    viewSize === 'M'
      ? 'max-w-[960px]'
      : viewSize === 'XL'
        ? 'max-w-none'
        : 'max-w-[1440px]';
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!confirmingReset) return;
    const t = window.setTimeout(() => setConfirmingReset(false), 5000);
    return () => window.clearTimeout(t);
  }, [confirmingReset]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <header className="no-print md:sticky md:top-0 z-50 bg-[#FAF9F6]/95 backdrop-blur border-b border-slate-200 shadow-xs">
      <div className={`${containerMaxWidthClass} mx-auto px-3 sm:px-6 py-2 transition-all`}>
        <div className="flex items-center justify-between gap-2 sm:gap-3 mb-2">
          <button
            type="button"
            onClick={onOpenInicio}
            title="Volver a la pantalla de Inicio y Login"
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slateBlue rounded-lg cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="./logoEdu.png"
                alt="Logo educativo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm sm:text-base tracking-tight text-ink whitespace-nowrap">
                  OpoNavarra
                </span>
                <span className="text-[11px] sm:text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-inkMuted whitespace-nowrap">
                  Studio
                </span>
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-inkMuted leading-none mt-0.5 truncate">
                Geografía e Historia (Secundaria) · Cuaderno de Rendimiento
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
            {/* Usuario / Estado Base de Datos */}
            {currentUser ? (
              <div className="inline-flex items-center gap-1.5 bg-white border border-salvia/35 rounded-lg px-2 py-1 text-[11px] shadow-2xs">
                <Cloud
                  className={`w-3.5 h-3.5 text-salvia shrink-0 ${
                    isCloudSyncing ? 'animate-pulse' : ''
                  }`}
                />
                <span className="font-semibold text-ink max-w-[110px] truncate hidden sm:inline">
                  {currentUser.displayName || currentUser.email}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Cerrar sesión"
                  className="p-0.5 rounded text-inkMuted hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  aria-label="Cerrar sesión"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenInicio}
                className="px-2.5 py-1.5 rounded-lg bg-slateBlueLight hover:bg-blue-100 border border-slateBlue/30 text-slateBlue text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Login</span>
              </button>
            )}

            {/* Exportar Copia JSON */}
            <button
              type="button"
              onClick={onExportJson}
              title="Descargar copia de seguridad en archivo JSON"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-salvia shrink-0" />
              <span className="hidden md:inline">Exportar Copia</span>
            </button>

            {/* Importar Copia JSON */}
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              title="Restaurar copia de seguridad desde un archivo JSON"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span className="hidden md:inline">Importar</span>
            </button>

            {confirmingReset ? (
              <div className="flex items-center gap-1 bg-amberLight/80 border border-amberAlert/40 rounded-lg px-2 py-1 text-[11px]">
                <span className="font-semibold text-amber-900 whitespace-nowrap">
                  ¿Reiniciar?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingReset(false);
                    onResetWorkspace();
                  }}
                  className="px-1.5 py-0.5 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-1.5 py-0.5 rounded bg-white text-ink font-semibold border border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                title="Restaurar datos por defecto"
                className="min-w-[34px] p-1.5 rounded-lg text-inkMuted hover:text-ink hover:bg-paperDark border border-transparent hover:border-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-slateBlue cursor-pointer flex items-center justify-center"
                aria-label="Restaurar datos por defecto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Navegación principal de pantallas"
            className="flex flex-wrap md:flex-nowrap items-center gap-1.5 text-[11px] sm:text-xs font-semibold"
          >
            <button
              type="button"
              onClick={onOpenInicio}
              className="whitespace-nowrap px-2.5 sm:px-3 py-1.5 rounded-md bg-white text-ink hover:bg-slate-100 border border-slate-300/80 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Home className="w-3 h-3 text-slateBlue shrink-0" />
              <span>Inicio</span>
            </button>
            {SCREEN_TABS.map((tab) => {
              const isActive = activeScreen === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectScreen(tab.id)}
                  className={`whitespace-nowrap px-2.5 sm:px-3 py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slateBlue cursor-pointer ${
                    isActive
                      ? 'bg-slateBlue text-white shadow-xs'
                      : 'bg-paperDark text-ink hover:bg-slate-200 border border-slate-200/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Selectores globales M · L · XL de Tamaño de Texto y Tamaño de Visualización */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <div
              role="group"
              aria-label="Selector de tamaño de texto"
              className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5 shadow-2xs"
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-inkMuted pl-1 pr-0.5">
                <Type className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                <span>Texto</span>
              </span>
              {SCALE_OPTIONS.map((opt) => {
                const active = textSize === opt.value;
                return (
                  <button
                    key={`txt-${opt.value}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeTextSize(opt.value)}
                    title={`Tamaño de texto ${opt.label}: ${
                      opt.value === 'M'
                        ? 'Normal'
                        : opt.value === 'L'
                          ? 'Grande'
                          : 'Muy grande'
                    }`}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-slateBlue text-white shadow-xs'
                        : 'text-inkMuted hover:text-ink hover:bg-paperDark'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Selector de tamaño de visualización"
              className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5 shadow-2xs"
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-inkMuted pl-1 pr-0.5">
                <Maximize2 className="w-3.5 h-3.5 text-salvia shrink-0" />
                <span>Vista</span>
              </span>
              {SCALE_OPTIONS.map((opt) => {
                const active = viewSize === opt.value;
                return (
                  <button
                    key={`view-${opt.value}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeViewSize(opt.value)}
                    title={`Tamaño de visualización ${opt.label}: ${
                      opt.value === 'M'
                        ? 'Compacta (lectura centrada)'
                        : opt.value === 'L'
                          ? 'Estándar'
                          : 'Pantalla amplia (XL)'
                    }`}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-salvia text-white shadow-xs'
                        : 'text-inkMuted hover:text-ink hover:bg-paperDark'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
