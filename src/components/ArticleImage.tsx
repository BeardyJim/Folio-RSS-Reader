import React, { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { CATEGORY_FALLBACK_IMAGES } from '../data/defaultFeeds';
import { FeedCategory } from '../types/news';

interface ArticleImageProps {
  src?: string;
  alt: string;
  category: FeedCategory;
  sourceName: string;
  className?: string;
}

export const ArticleImage: React.FC<ArticleImageProps> = ({
  src,
  alt,
  category,
  sourceName,
  className = '',
}) => {
  const fallbackAsset = CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Technology;
  const [stage, setStage] = useState<'primary' | 'fallback' | 'css'>(src ? 'primary' : 'fallback');

  const activeSrc = stage === 'primary' && src ? src : fallbackAsset;

  if (stage === 'css') {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--bg-subtle)] text-[var(--text-muted)] select-none ${className}`}
        aria-label={alt}
      >
        <Newspaper className="w-6 h-6 opacity-50 mb-1.5" />
        <span className="text-[11px] font-medium tracking-wide uppercase px-3 text-center truncate max-w-full">
          {sourceName}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (stage === 'primary') {
          setStage('fallback');
        } else {
          setStage('css');
        }
      }}
      className={`object-cover bg-[var(--bg-subtle)] ${className}`}
    />
  );
};
