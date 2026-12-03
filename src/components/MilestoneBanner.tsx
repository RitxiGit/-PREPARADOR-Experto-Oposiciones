import React from 'react';
import { Award, X } from 'lucide-react';

export interface MilestoneNotice {
  id: string;
  percent: 25 | 50 | 75 | 100;
  message: string;
}

interface MilestoneBannerProps {
  notice: MilestoneNotice | null;
  onDismiss: () => void;
}

export const MilestoneBanner: React.FC<MilestoneBannerProps> = ({
  notice,
  onDismiss,
}) => {
  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-salviaLight/75 border border-salvia/35 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-ink shadow-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Award className="w-4 h-4 text-salvia shrink-0" />
        <p className="font-medium leading-snug text-salvia">{notice.message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 rounded hover:bg-white/70 text-inkMuted hover:text-ink shrink-0 cursor-pointer"
        aria-label="Cerrar aviso de hito"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
