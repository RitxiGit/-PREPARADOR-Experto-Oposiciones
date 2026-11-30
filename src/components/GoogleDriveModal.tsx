import React, { useEffect, useState } from 'react';
import { Cloud, FileText, Loader2, X } from 'lucide-react';
import {
  downloadDriveFileBlob,
  getDriveAccessToken,
  initDriveAuth,
  listUserDrivePdfs,
  signInWithGoogleDrive,
  type DriveFileItem,
} from '../utils/googleDrive';

interface GoogleDriveModalProps {
  onImportBlob: (blob: Blob, fileName: string) => Promise<void>;
  onClose: () => void;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  onImportBlob,
  onClose,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchingFiles, setFetchingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [importingId, setImportingId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      async (_user, token) => {
        setIsAuthenticated(true);
        void loadDriveFiles(token);
      },
      () => {
        setIsAuthenticated(false);
        setFetchingFiles(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const loadDriveFiles = async (token?: string) => {
    setError(null);
    setFetchingFiles(true);
    try {
      const accessToken = token ?? (await getDriveAccessToken());
      if (!accessToken) {
        setIsAuthenticated(false);
        setFetchingFiles(false);
        return;
      }
      const pdfs = await listUserDrivePdfs(accessToken);
      setFiles(pdfs);
      setIsAuthenticated(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al conectar con Google Drive.');
    } finally {
      setFetchingFiles(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithGoogleDrive();
      setIsAuthenticated(true);
      await loadDriveFiles(result.accessToken);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'No se pudo completar la autenticación con Google.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedFileIds((curr) =>
      curr.includes(id) ? curr.filter((i) => i !== id) : [...curr, id]
    );
  };

  const handleImportSelected = async () => {
    const token = await getDriveAccessToken();
    if (!token) return;

    for (const fileId of selectedFileIds) {
      const fileObj = files.find((f) => f.id === fileId);
      if (!fileObj) continue;
      setImportingId(fileId);
      setError(null);
      try {
        const blob = await downloadDriveFileBlob(fileId, token);
        await onImportBlob(blob, fileObj.name);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? `Error al importar "${fileObj.name}": ${err.message}`
            : `Error al importar "${fileObj.name}".`
        );
        setImportingId(null);
        return;
      }
    }
    setImportingId(null);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-paper">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-slateBlue" />
            <h3 className="text-sm font-bold text-ink">
              Importar Temario desde Google Drive
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-inkMuted"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {!isAuthenticated ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-slateBlue flex items-center justify-center mx-auto">
                <Cloud className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h4 className="font-bold text-sm text-ink">
                  Conéctate con tu cuenta de Google
                </h4>
                <p className="text-xs text-inkMuted leading-relaxed">
                  Para buscar y seleccionar tus PDFs de temario almacenados en Google Drive, autoriza el acceso seguro con permisos de lectura.
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleSignIn()}
                className="gsi-material-button mx-auto shadow-xs"
              >
                <div className="gsi-material-button-state"></div>
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block', width: '18px', height: '18px' }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                      <path fill="none" d="M0 0h48v48H0z"></path>
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {loading ? 'Conectando...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          ) : fetchingFiles ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-slateBlue mx-auto" />
              <p className="text-inkMuted font-medium">Cargando tus PDFs desde Google Drive...</p>
            </div>
          ) : files.length === 0 ? (
            <div className="py-10 text-center space-y-2 bg-paper rounded-xl border border-dashed border-slate-300">
              <p className="font-semibold text-ink">No se encontraron archivos PDF en tu Google Drive.</p>
              <p className="text-inkMuted">Sube tus temas en PDF a tu Drive para poder seleccionarlos aquí.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink">
                  Selecciona los PDFs ({files.length} encontrados):
                </span>
                <span className="font-mono text-slateBlue font-bold">
                  {selectedFileIds.length} seleccionados
                </span>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 border border-slate-200 rounded-xl p-2 bg-paper">
                {files.map((f) => {
                  const isChecked = selectedFileIds.includes(f.id);
                  const isImporting = importingId === f.id;
                  return (
                    <label
                      key={f.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-slateBlueLight/60 border-slateBlue/30 text-ink'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelect(f.id)}
                          className="accent-slateBlue rounded w-4 h-4 shrink-0"
                        />
                        <FileText className="w-4 h-4 text-slateBlue shrink-0" />
                        <span className="font-medium truncate">{f.name}</span>
                      </div>
                      {isImporting && (
                        <span className="flex items-center gap-1 text-[11px] text-slateBlue font-bold shrink-0">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Resumiendo...</span>
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-amberLight border border-amberAlert/40 text-amber-900 rounded-lg">
              {error}
            </div>
          )}
        </div>

        {isAuthenticated && files.length > 0 && (
          <div className="px-5 py-3.5 bg-paper border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-ink hover:bg-slate-100 font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={selectedFileIds.length === 0 || Boolean(importingId)}
              onClick={() => void handleImportSelected()}
              className="px-4 py-2 bg-slateBlue hover:bg-blue-900 text-white rounded-lg font-semibold disabled:opacity-50 flex items-center gap-1.5"
            >
              {importingId ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importando y resumiendo...</span>
                </>
              ) : (
                <span>Importar {selectedFileIds.length} seleccionados</span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
