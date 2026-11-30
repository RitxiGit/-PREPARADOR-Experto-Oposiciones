import React from 'react';
import { X, HelpCircle } from 'lucide-react';

interface InfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const InfoModal: React.FC<InfoModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/40 backdrop-blur-xs animate-fadeIn">
      <div
        className="bg-paper border border-terracotta/20 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col transform transition-transform animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-sand border-b border-terracotta/10">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-terracottaLight text-terracotta">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-serif font-bold text-charcoal">{title}</h3>
              {subtitle && <p className="text-xs text-taupe font-medium">{subtitle}</p>}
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

        <div className="p-6 text-sm text-charcoal/90 font-sans space-y-4 max-h-[70vh] overflow-y-auto">
          {children}
        </div>

        <div className="px-6 py-3 bg-sand border-t border-terracotta/10 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-terracotta text-white font-serif text-sm rounded-lg hover:bg-terracotta/90 transition-colors shadow-sm"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
