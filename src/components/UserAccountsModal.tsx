import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Database,
  Download,
  FileText,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { DatabaseFileInfo, SpecialtyId } from '../types';
import {
  auth,
  listUserDatabaseFiles,
  signInWithGoogleAccount,
  signOutCurrentUser,
} from '../utils/cloudSync';
import { deletePdfBlob, getPdfBlob } from '../utils/pdfStorage';
import { InfoButton } from './InfoButton';

interface UserAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserName: string | null;
  currentSpecialty: SpecialtyId;
  activeProfileId: string;
  onSwitchProfile: (profileId: string, profileName: string, specialty: SpecialtyId) => void;
}

export const UserAccountsModal: React.FC<UserAccountsModalProps> = ({
  isOpen,
  onClose,
  currentUserName,
  currentSpecialty,
  activeProfileId,
  onSwitchProfile,
}) => {
  const [currentUser, setCurrentUser] = useState(auth.currentUser);
  const [files, setFiles] = useState<DatabaseFileInfo[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  const loadFiles = async () => {
    if (!currentUser) {
      setFiles([]);
      return;
    }
    setLoadingFiles(true);
    try {
      const dbFiles = await listUserDatabaseFiles();
      setFiles(dbFiles);
    } catch {
      // Ignored
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    if (isOpen && currentUser) {
      void loadFiles();
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const user = await signInWithGoogleAccount();
      setSuccessMsg(`Conectado como ${user.displayName || user.email}`);
      void loadFiles();
      window.setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al iniciar sesión con Google.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOutCurrentUser();
      setFiles([]);
      setSuccessMsg('Sesión cerrada.');
      window.setTimeout(() => setSuccessMsg(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cerrar sesión.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDownloadFile = async (file: DatabaseFileInfo) => {
    try {
      const blob = await getPdfBlob(file.id);
      if (!blob) throw new Error('No se pudo descargar el archivo.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al descargar archivo.');
    }
  };

  const handleDeleteFile = async (file: DatabaseFileInfo) => {
    if (!confirm(`¿Deseas eliminar "${file.name}" de la base de datos?`)) return;
    try {
      await deletePdfBlob(file.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      setSuccessMsg(`Archivo "${file.name}" eliminado de la base de datos.`);
      window.setTimeout(() => setSuccessMsg(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar archivo.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/40 backdrop-blur-xs animate-fadeIn">
      <div
        className="bg-paper border border-terracotta/20 rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 bg-sand border-b border-terracotta/10">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-terracottaLight text-terracotta">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-serif font-bold text-charcoal">
                  Usuarios y Base de Datos Firebase
                </h3>
                <InfoButton guideKey="multiUser" />
              </div>
              <p className="text-xs text-taupe font-medium">
                Almacenamiento en la nube y separación estricta de temarios
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-taupe hover:text-charcoal hover:bg-parchment rounded-lg transition-colors"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mensajes de aviso */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto space-y-6 text-xs">
          {/* SECCIÓN 1: Perfiles de Usuario y Especialidad */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-terracotta" />
                <span className="font-bold text-charcoal uppercase tracking-wider text-[11px]">
                  Selección de Usuario y Temario
                </span>
                <InfoButton guideKey="databaseFiles" />
              </div>
              <span className="text-[10px] text-taupe">Dos usuarios y temarios independientes</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Usuario 1 */}
              <div
                onClick={() =>
                  onSwitchProfile(
                    'usuario-1',
                    'Usuario 1 · Geografía e Historia',
                    'geografia-historia'
                  )
                }
                className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                  activeProfileId === 'usuario-1' || currentSpecialty === 'geografia-historia'
                    ? 'bg-salviaLight/50 border-salvia shadow-xs ring-1 ring-salvia/30'
                    : 'bg-white hover:bg-parchment border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm text-charcoal">Usuario 1</span>
                  {(activeProfileId === 'usuario-1' ||
                    currentSpecialty === 'geografia-historia') && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-salvia text-white">
                      Activo
                    </span>
                  )}
                </div>
                <p className="font-semibold text-salvia mb-1">Geografía e Historia (Secundaria)</p>
                <p className="text-[11px] text-taupe">
                  Temario de 72 temas · Bloques físicos, humanos y forales de Navarra.
                </p>
              </div>

              {/* Usuario 2 */}
              <div
                onClick={() =>
                  onSwitchProfile(
                    'usuario-2',
                    'Usuario 2 · Sistemas Informáticos',
                    'sistemas-informaticos'
                  )
                }
                className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                  activeProfileId === 'usuario-2' ||
                  currentSpecialty === 'sistemas-informaticos'
                    ? 'bg-slateBlueLight/60 border-slateBlue shadow-xs ring-1 ring-slateBlue/30'
                    : 'bg-white hover:bg-parchment border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm text-charcoal">Usuario 2</span>
                  {(activeProfileId === 'usuario-2' ||
                    currentSpecialty === 'sistemas-informaticos') && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slateBlue text-white">
                      Activo
                    </span>
                  )}
                </div>
                <p className="font-semibold text-slateBlue mb-1">
                  Técnico en Sistemas Informáticos (FP)
                </p>
                <p className="text-[11px] text-taupe">
                  Temario de 65 temas · Hardware, SO, redes, seguridad y bases de datos.
                </p>
              </div>
            </div>
          </div>

          {/* SECCIÓN 2: Conexión Cuenta Google / Firebase */}
          <div className="bg-sand/60 rounded-xl p-4 border border-terracotta/15 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-slateBlue" />
                <span className="font-bold text-charcoal text-[11px] uppercase tracking-wider">
                  Cuenta Cloud Firebase y Google
                </span>
              </div>
              {currentUser ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Conectado: {currentUser.email || currentUser.displayName}
                  </span>
                  <button
                    onClick={handleSignOut}
                    disabled={authLoading}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-md text-[11px] font-semibold text-inkMuted hover:text-red-600 flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleGoogleSignIn}
                  disabled={authLoading}
                  className="px-3 py-1.5 bg-slateBlue text-white hover:bg-blue-900 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                >
                  {authLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5" />
                  )}
                  <span>Iniciar sesión con Google (Cuenta 1 o 2)</span>
                </button>
              )}
            </div>

            <p className="text-[11px] text-charcoal/80 leading-relaxed">
              Cada usuario que inicie sesión con su cuenta de Google almacena sus datos y todos los
              archivos que suba de manera 100% aislada en la colección de Firestore{' '}
              <code className="bg-white/80 px-1 py-0.5 rounded font-mono text-[10px]">
                users/{'{userId}'}
              </code>
              .
            </p>
          </div>

          {/* SECCIÓN 3: Archivos Subidos por este Usuario a la Base de Datos */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-salvia" />
                <span className="font-bold text-charcoal uppercase tracking-wider text-[11px]">
                  Archivos Guardados en la Base de Datos ({files.length})
                </span>
              </div>
              {currentUser && (
                <button
                  onClick={() => void loadFiles()}
                  disabled={loadingFiles}
                  className="text-[11px] text-slateBlue hover:underline flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingFiles ? 'animate-spin' : ''}`} />
                  <span>Actualizar lista</span>
                </button>
              )}
            </div>

            {!currentUser ? (
              <div className="p-4 rounded-xl bg-paperDark border border-dashed border-slate-300 text-center space-y-1">
                <p className="text-inkMuted text-[11px]">
                  Inicia sesión con tu cuenta de Google arriba para ver la lista de archivos que has
                  subido a tu base de datos de Firebase.
                </p>
              </div>
            ) : loadingFiles ? (
              <div className="p-4 flex items-center justify-center gap-2 text-taupe">
                <Loader2 className="w-4 h-4 animate-spin text-terracotta" />
                <span>Cargando archivos de la base de datos...</span>
              </div>
            ) : files.length === 0 ? (
              <div className="p-4 rounded-xl bg-paperDark border border-dashed border-slate-300 text-center space-y-1">
                <p className="text-inkMuted text-[11px]">
                  No hay archivos subidos en esta cuenta todavía.
                </p>
                <p className="text-[10px] text-taupe">
                  Al subir un temario o documento PDF en el Diagnóstico o en las Fuentes de un tema,
                  se guardará automáticamente aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {files.map((file) => (
                  <div
                    key={file.id}
                    className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 shadow-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-charcoal truncate block text-[11px]">
                          {file.name}
                        </span>
                        <div className="flex items-center gap-2 text-[10px] text-taupe">
                          <span>{Math.round(file.size / 1024)} KB</span>
                          <span>•</span>
                          <span>{new Date(file.uploadedAt).toLocaleDateString()}</span>
                          <span>•</span>
                          <span className="text-salvia font-medium">Firestore ({file.totalChunks} chunks)</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => void handleDownloadFile(file)}
                        title="Descargar este archivo"
                        className="p-1 text-slateBlue hover:bg-slateBlueLight rounded"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDeleteFile(file)}
                        title="Eliminar de la base de datos"
                        className="p-1 text-inkMuted hover:text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pie */}
        <div className="px-6 py-3 bg-sand border-t border-terracotta/10 flex items-center justify-between">
          <span className="text-[11px] text-taupe">
            Usuario actual:{' '}
            <strong className="text-charcoal">{currentUserName || 'Sin nombre'}</strong> (
            {currentSpecialty === 'geografia-historia'
              ? 'Geografía e Historia'
              : 'Sistemas Informáticos'}
            )
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-terracotta text-white font-serif text-xs rounded-lg hover:bg-terracotta/90 transition-colors shadow-sm font-semibold"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
