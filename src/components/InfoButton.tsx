import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { INFO_GUIDES, InfoGuideItem } from '../data/infoContent';
import { InfoModal } from './InfoModal';

interface InfoButtonProps {
  guideKey: keyof typeof INFO_GUIDES;
  className?: string;
  label?: string;
}

export const InfoButton: React.FC<InfoButtonProps> = ({
  guideKey,
  className = '',
  label,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const guide: InfoGuideItem = INFO_GUIDES[guideKey] || {
    title: 'Información',
    subtitle: 'Ayuda de OpoNavarra Studio',
    content: ['Información de ayuda sobre esta sección.'],
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        className={`inline-flex items-center space-x-1 text-terracotta hover:text-terracotta/80 bg-terracottaLight/50 hover:bg-terracottaLight px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${className}`}
        title={`Ver información sobre ${guide.title}`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
        {label && <span>{label}</span>}
      </button>

      <InfoModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={guide.title}
        subtitle={guide.subtitle}
      >
        {guide.content.map((paragraph, idx) => (
          <p key={idx} className="leading-relaxed">
            {paragraph}
          </p>
        ))}
      </InfoModal>
    </>
  );
};
