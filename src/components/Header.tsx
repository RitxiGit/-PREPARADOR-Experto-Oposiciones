import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Download, RotateCcw, Upload } from 'lucide-react';
import type { ScreenId, SpecialtyId } from '../types';

interface HeaderProps {
  activeScreen: ScreenId;
  specialty: SpecialtyId;
  onSelectScreen: (screen: ScreenId) => void;
  onResetWorkspace: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

const SCREEN_TABS: Array<{ id: ScreenId; label: string }> = [
  { id: 1, label: '1. Diagnóstico' },
  { id: 2, label: '2. Planificador' },
  { id: 3, label: '3. Dashboard' },
  { id: 4, label: '4. Espacio Tema' },
  { id: 5, label: '5. Folio en Blanco' },
];

export const Header: React.FC<HeaderProps> = ({
  activeScreen,
  onSelectScreen,
  onResetWorkspace,
  onExportJson,
  onImportJson,
}) => {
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
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-2 sm:gap-3 mb-2">
          <button
            type="button"
            onClick={() => onSelectScreen(1)}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slateBlue rounded-lg cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden bg-slateBlue flex items-center justify-center shadow-xs shrink-0 border border-slate-200">
              <img
                src="/src/assets/images/educational_app_logo_1796202218006.jpg"
                alt="Logo educativo"
                className="w-full h-full object-cover"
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
            {/* Exportar Copia JSON */}
            <button
              type="button"
              onClick={onExportJson}
              title="Descargar copia de seguridad en archivo JSON"
              className="min-h-[38px] md:min-h-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-salvia shrink-0" />
              <span className="hidden sm:inline">Exportar Copia</span>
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
              className="min-h-[38px] md:min-h-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span className="hidden sm:inline">Importar</span>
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
                className="min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 p-1.5 rounded-lg text-inkMuted hover:text-ink hover:bg-paperDark border border-transparent hover:border-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-slateBlue cursor-pointer flex items-center justify-center"
                aria-label="Restaurar datos por defecto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="Navegación principal de pantallas"
          className="flex flex-wrap md:flex-nowrap items-center gap-1.5 text-[11px] sm:text-xs font-semibold"
        >
          {SCREEN_TABS.map((tab) => {
            const isActive = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectScreen(tab.id)}
                className={`whitespace-nowrap px-2.5 sm:px-3 py-2 md:py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slateBlue cursor-pointer ${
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
      </div>
    </header>
  );
};
