import React from 'react';
import { Award, X } from 'lucide-react';
import type { TopicItem } from '../types';

interface MilestoneBannerProps {
  userName: string;
  topics: TopicItem[];
  targetTopics: number;
  streakDays: number;
  dismissedMilestones: string[];
  onDismiss: (milestoneId: string) => void;
}

interface MilestoneItem {
  id: string;
  message: string;
}

export const MilestoneBanner: React.FC<MilestoneBannerProps> = ({
  userName,
  topics,
  targetTopics,
  streakDays,
  dismissedMilestones,
  onDismiss,
}) => {
  const selected = topics.filter((t) => t.selected);
  const readyCount = selected.filter((t) => t.status === 'ready').length;
  const safeTarget = Math.max(1, targetTopics);
  const pct = Math.round((readyCount / safeTarget) * 100);

  const tanda1 = selected.filter((t) => t.tanda === 1);
  const tanda1Done = tanda1.length > 0 && tanda1.every((t) => t.status === 'ready');

  const candidates: MilestoneItem[] = [];

  if (readyCount >= safeTarget) {
    candidates.push({
      id: `goal-100-${safeTarget}`,
      message: `${userName}, has alcanzado el 100% de tu meta (${readyCount} temas listos). Estás en posición sólida ante el tribunal.`,
    });
  } else if (pct >= 50) {
    candidates.push({
      id: `halfway-50-${safeTarget}`,
      message: `${userName}, ya has superado el ${pct}% de tu objetivo (${readyCount} de ${safeTarget} temas redactados). Buen ritmo.`,
    });
  }

  if (tanda1Done) {
    candidates.push({
      id: 'tanda-1-100',
      message: `${userName}, has completado todos los temas de la Tanda 1. Es buen momento para consolidarlos en Folio en Blanco.`,
    });
  }

  if (streakDays >= 7) {
    candidates.push({
      id: 'streak-7',
      message: `${userName}, llevas ${streakDays} días seguidos manteniendo tu hábito de estudio y repaso.`,
    });
  }

  if (readyCount >= 1 && pct < 50) {
    candidates.push({
      id: 'first-ready',
      message: `${userName}, ya tienes ${readyCount} temas listos al 100% de tu meta de ${safeTarget}. Paso a paso se consolida el bloque.`,
    });
  }

  const activeMilestone = candidates.find(
    (m) => !dismissedMilestones.includes(m.id)
  );

  if (!activeMilestone) return null;

  return (
    <div className="bg-salviaLight/60 border border-salvia/30 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-ink">
      <div className="flex items-center gap-2.5 min-w-0">
        <Award className="w-4 h-4 text-salvia shrink-0" />
        <p className="font-medium leading-snug">{activeMilestone.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(activeMilestone.id)}
        className="p-1 rounded hover:bg-white/70 text-inkMuted hover:text-ink shrink-0"
        aria-label="Cerrar aviso de hito"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
