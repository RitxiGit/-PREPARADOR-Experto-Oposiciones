import React, { useRef } from 'react';
import {
  Cloud,
  Database,
  Download,
  Loader2,
  Pencil,
  RotateCcw,
  Upload,
  Users,
} from 'lucide-react';
import type { ScreenId, SpecialtyId } from '../types';
import { SPECIALTIES } from '../data/initialData';
import { InfoButton } from './InfoButton';

interface HeaderProps {
  activeScreen: ScreenId;
  userName: string | null;
  specialty: SpecialtyId;
  cloudSyncing: boolean;
  onEditUserName: () => void;
  onSelectScreen: (screen: ScreenId) => void;
  onResetWorkspace: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCloudSync: () => void;
  onOpenAccountsModal: () => void;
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
  userName,
  specialty,
  cloudSyncing,
  onEditUserName,
  onSelectScreen,
  onResetWorkspace,
  onExportJson,
  onImportJson,
  onCloudSync,
  onOpenAccountsModal,
}) => {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const specialtyObj = SPECIALTIES.find((s) => s.id === specialty) ?? SPECIALTIES[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <header className="no-print sticky top-0 z-50 bg-[#FAF9F6]/95 backdrop-blur border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-3 mb-2">
          <button
            type="button"
            onClick={() => onSelectScreen(1)}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slateBlue rounded-lg cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slateBlue flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0">
              ON
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-base tracking-tight text-ink whitespace-nowrap">
                  OpoNavarra
                </span>
                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-inkMuted whitespace-nowrap">
                  Studio
                </span>
              </div>
              <p className="text-[11px] text-inkMuted leading-none mt-0.5">
                Secundaria y FP · Cuaderno de Rendimiento
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {/* Selector y estado de Base de Datos y Usuarios */}
            <button
              type="button"
              onClick={onOpenAccountsModal}
              title="Gestionar usuarios, temarios y archivos almacenados en la base de datos"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-charcoal bg-white hover:bg-parchment px-2.5 py-1.5 rounded-lg border border-slate-300 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <div className="relative flex items-center justify-center">
                <Database className="w-3.5 h-3.5 text-salvia" />
                <span className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-salvia rounded-full animate-ping" />
                <span className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-salvia rounded-full" />
              </div>
              <span className="hidden sm:inline font-bold">Base de Datos & Usuarios</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-salviaLight text-salvia font-bold">
                {specialty === 'geografia-historia' ? 'G. e Historia' : 'Sistemas FP'}
              </span>
            </button>

            <InfoButton guideKey="databaseFiles" />

            {userName && (
              <button
                type="button"
                onClick={onEditUserName}
                title="Cambiar tu nombre de opositor"
                className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink bg-white hover:bg-paperDark px-2.5 py-1 rounded-full border border-slate-200 transition-colors whitespace-nowrap"
              >
                <span>{userName}</span>
                <Pencil className="w-2.5 h-2.5 text-inkMuted shrink-0" />
              </button>
            )}

            {/* Sincronización Nube Firebase */}
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={onCloudSync}
              title="Guardar y sincronizar todo tu progreso y archivos en Firebase"
              className="px-2.5 py-1.5 rounded-lg bg-slateBlue text-white hover:bg-blue-900 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {cloudSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden md:inline">Sincronizar Nube</span>
            </button>

            {/* Exportar Copia JSON */}
            <button
              type="button"
              onClick={onExportJson}
              title="Descargar copia de seguridad en archivo JSON"
              className="px-2 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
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
              className="px-2 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span className="hidden md:inline">Importar</span>
            </button>

            <button
              type="button"
              onClick={onResetWorkspace}
              title="Restaurar datos iniciales de demostración"
              className="p-1.5 rounded-lg text-inkMuted hover:text-ink hover:bg-paperDark border border-transparent hover:border-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-slateBlue cursor-pointer"
              aria-label="Restaurar datos iniciales"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <nav
          aria-label="Navegación principal de pantallas"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scroll text-xs font-semibold"
        >
          {SCREEN_TABS.map((tab) => {
            const isActive = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectScreen(tab.id)}
                className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slateBlue cursor-pointer ${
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
