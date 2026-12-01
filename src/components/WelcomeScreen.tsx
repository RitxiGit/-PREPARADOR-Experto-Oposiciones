import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface WelcomeScreenProps {
  onSubmitName: (name: string) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onSubmitName }) => {
  const [nameInput, setNameInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onSubmitName(trimmed);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1E293B] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-7 sm:p-9 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slateBlue flex items-center justify-center text-white font-bold text-base shadow-xs shrink-0">
            ON
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-lg tracking-tight text-ink">OpoNavarra</span>
              <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-inkMuted">
                Studio
              </span>
            </div>
            <p className="text-xs text-inkMuted mt-0.5">
              Geografía e Historia (Secundaria) · Cuaderno de Rendimiento
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-1.5">
          <h1 className="text-xl font-bold text-ink tracking-tight">
            Prepara tu temario con orden y calma
          </h1>
          <p className="text-xs text-inkMuted leading-relaxed">
            Todo tu trabajo se guarda en este dispositivo sin cuentas ni contraseñas. Solo dinos tu nombre para personalizar tu seguimiento de progreso.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="welcome-name-input"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Tu nombre
            </label>
            <input
              id="welcome-name-input"
              type="text"
              autoFocus
              required
              maxLength={40}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Ej. Raquel"
              className="w-full text-sm bg-paper border border-slate-300 rounded-lg px-3.5 py-2.5 text-ink placeholder:text-inkLight focus:outline-none focus:border-slateBlue focus:ring-2 focus:ring-slateBlue/10"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <span>Entrar al cuaderno</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
