import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const STORAGE_KEY = 'oponavarra_studio_state_v1';

function resetScreenToDiagnostic(): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsed.activeScreen = 1;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    }
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  window.location.reload();
}

function clearLocalAppDataAndReload(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && /^oponavarra/i.test(key)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
  window.location.reload();
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo): void {
    console.error('OpoNavarra Studio render error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] text-[#1E293B] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 text-center">
            <div className="space-y-1">
              <h1 className="text-base font-bold text-[#1E293B]">OpoNavarra Studio</h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Se detectó un problema al mostrar la vista guardada. Puedes volver a la pantalla de inicio sin perder tus temas o restaurar una copia limpia.
              </p>
            </div>

            {this.state.errorMessage && (
              <div className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-left break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={resetScreenToDiagnostic}
                className="px-3.5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Ir a Inicio (1. Diagnóstico)
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1E293B] border border-slate-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                Recargar aplicación
              </button>
              <button
                type="button"
                onClick={clearLocalAppDataAndReload}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-red-50 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Restaurar copia limpia
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function renderFatalFallback(container: HTMLElement, reason: string): void {
  const wrapper = document.createElement('div');
  wrapper.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#FAF9F6;color:#1E293B;font-family:system-ui,sans-serif;';

  const card = document.createElement('div');
  card.style.cssText =
    'max-width:460px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,0.05);';

  const title = document.createElement('h1');
  title.style.cssText = 'font-size:16px;font-weight:700;margin:0 0 8px 0;';
  title.textContent = 'OpoNavarra Studio';

  const desc = document.createElement('p');
  desc.style.cssText = 'font-size:13px;color:#475569;margin:0 0 12px 0;line-height:1.5;';
  desc.textContent =
    'No se pudo inicializar la aplicación con los datos guardados en este navegador.';

  const detail = document.createElement('p');
  detail.style.cssText =
    'font-size:11px;color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin:0 0 16px 0;word-break:break-word;';
  detail.textContent = reason;

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;';

  const btnReload = document.createElement('button');
  btnReload.type = 'button';
  btnReload.textContent = 'Recargar página';
  btnReload.style.cssText =
    'padding:8px 14px;border-radius:8px;background:#1E3A8A;color:#fff;border:none;font-size:12px;font-weight:600;cursor:pointer;';
  btnReload.addEventListener('click', () => window.location.reload());

  const btnReset = document.createElement('button');
  btnReset.type = 'button';
  btnReset.textContent = 'Restaurar copia limpia';
  btnReset.style.cssText =
    'padding:8px 14px;border-radius:8px;background:#fff;color:#b91c1c;border:1px solid #fecaca;font-size:12px;font-weight:600;cursor:pointer;';
  btnReset.addEventListener('click', clearLocalAppDataAndReload);

  btnRow.appendChild(btnReload);
  btnRow.appendChild(btnReset);
  card.appendChild(title);
  card.appendChild(desc);
  if (reason) card.appendChild(detail);
  card.appendChild(btnRow);
  wrapper.appendChild(card);

  container.replaceChildren(wrapper);
}

const rootEl = document.getElementById('root');

if (rootEl) {
  window.addEventListener('error', (ev) => {
    const loaderStillPresent = Boolean(rootEl.querySelector('[data-boot-loader="1"]'));
    if (loaderStillPresent || rootEl.childElementCount === 0) {
      const msg = ev.error instanceof Error ? ev.error.message : ev.message || 'Error al cargar módulo';
      renderFatalFallback(rootEl, msg);
    }
  });

  try {
    createRoot(rootEl).render(
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? 'Error de inicialización');
    renderFatalFallback(rootEl, msg);
  }
}

