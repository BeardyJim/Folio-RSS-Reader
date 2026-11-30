import React, { useEffect, useMemo, useState } from 'react';
import { Film, Rss } from 'lucide-react';

interface SourceFaviconProps {
  siteUrl?: string;
  fallbackUrl?: string;
  title?: string;
  kind?: 'news' | 'video';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

function extractHost(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname ? parsed.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

export const SourceFavicon: React.FC<SourceFaviconProps> = ({
  siteUrl,
  fallbackUrl,
  title = '',
  kind = 'news',
  size = 'xs',
  className = '',
}) => {
  const host = useMemo(
    () => extractHost(siteUrl) || extractHost(fallbackUrl),
    [siteUrl, fallbackUrl]
  );

  // stage 0: Google favicon service (handles link[rel=icon], apple-touch-icon, etc.)
  // stage 1: direct /favicon.ico fallback
  // stage 2: Lucide icon fallback
  const [stage, setStage] = useState<0 | 1 | 2>(host ? 0 : 2);

  useEffect(() => {
    setStage(host ? 0 : 2);
  }, [host]);

  const boxSize =
    size === 'md'
      ? 'w-5 h-5 rounded-[5px]'
      : size === 'sm'
        ? 'w-4 h-4 rounded-[4px]'
        : 'w-3.5 h-3.5 rounded-[3px]';

  const iconSize =
    size === 'md' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-3 h-3' : 'w-2.5 h-2.5';

  if (!host || stage === 2) {
    const FallbackIcon = kind === 'video' ? Film : Rss;
    return (
      <span
        aria-hidden="true"
        title={title || undefined}
        className={`inline-flex items-center justify-center shrink-0 bg-[var(--bg-subtle)] text-[var(--accent)] ${boxSize} ${className}`}
      >
        <FallbackIcon className={iconSize} />
      </span>
    );
  }

  const src =
    stage === 0
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`
      : `https://${host}/favicon.ico`;

  return (
    <span
      aria-hidden="true"
      title={title || undefined}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-white/95 p-[1px] ring-1 ring-black/10 dark:ring-white/15 ${boxSize} ${className}`}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setStage((prev) => (prev === 0 ? 1 : 2))}
        onLoad={(e) => {
          if (e.currentTarget.naturalWidth === 0) {
            setStage((prev) => (prev === 0 ? 1 : 2));
          }
        }}
        className="w-full h-full object-contain rounded-[2px]"
      />
    </span>
  );
};
