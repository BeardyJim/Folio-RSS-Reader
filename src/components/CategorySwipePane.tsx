import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CategorySwipePaneProps {
  categories: string[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  className?: string;
  children: React.ReactNode;
}

export const CategorySwipePane: React.FC<CategorySwipePaneProps> = ({
  categories,
  activeCategory,
  onSelectCategory,
  className = '',
  children,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const prevCategoryRef = useRef<string>(activeCategory);
  const [animState, setAnimState] = useState<{
    key: number;
    direction: 'left' | 'right' | null;
  }>({ key: 0, direction: null });

  const [swipeHint, setSwipeHint] = useState<{
    label: string;
    side: 'left' | 'right';
    ready: boolean;
  } | null>(null);

  const gestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    axis: 'undecided' | 'horizontal' | 'vertical';
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDx: 0,
    axis: 'undecided',
  });

  // Trigger smooth directional enter animation whenever activeCategory changes
  useEffect(() => {
    const prev = prevCategoryRef.current;
    if (prev === activeCategory) return;

    const prevIdx = categories.indexOf(prev);
    const nextIdx = categories.indexOf(activeCategory);
    prevCategoryRef.current = activeCategory;

    let direction: 'left' | 'right' = 'right';
    if (prevIdx !== -1 && nextIdx !== -1) {
      direction = nextIdx > prevIdx ? 'right' : 'left';
    }

    setAnimState((s) => ({ key: s.key + 1, direction }));

    // Reset feed scroll position to top when switching categories
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeCategory, categories]);

  const resetTrackTransform = (withTransition: boolean) => {
    const el = trackRef.current;
    if (!el) return;
    if (!withTransition) {
      el.style.transition = '';
      el.style.transform = '';
      el.style.opacity = '';
      return;
    }
    el.style.transition =
      'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out';
    el.style.transform = 'translate3d(0px, 0, 0)';
    el.style.opacity = '1';
    window.setTimeout(() => {
      if (trackRef.current && !gestureRef.current.active) {
        trackRef.current.style.transition = '';
        trackRef.current.style.transform = '';
        trackRef.current.style.opacity = '';
      }
    }, 230);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || categories.length <= 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    gestureRef.current = {
      active: true,
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      startTime: performance.now(),
      lastDx: 0,
      axis: 'undecided',
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - g.startX;
    const dy = e.touches[0].clientY - g.startY;
    g.lastDx = dx;

    if (g.axis === 'undecided') {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) >= Math.abs(dx) * 0.9) {
        g.axis = 'vertical';
        return;
      }
      if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 12) {
        g.axis = 'horizontal';
      } else {
        return;
      }
    }

    if (g.axis !== 'horizontal') return;

    const currentIdx = categories.indexOf(activeCategory);
    if (currentIdx === -1) return;

    const targetIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;
    const hasTarget = targetIdx >= 0 && targetIdx < categories.length;

    // Gentle rubber-band at edges, responsive follow when switching
    const dampedX = hasTarget
      ? Math.max(-110, Math.min(110, dx * 0.45))
      : Math.max(-36, Math.min(36, dx * 0.18));

    const el = trackRef.current;
    if (el) {
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dampedX}px, 0, 0)`;
      el.style.opacity = hasTarget
        ? String(Math.max(0.68, 1 - Math.abs(dampedX) / 300))
        : '1';
    }

    if (hasTarget && Math.abs(dx) > 22) {
      setSwipeHint({
        label: categories[targetIdx],
        side: dx < 0 ? 'right' : 'left',
        ready: Math.abs(dx) >= 54,
      });
    } else {
      setSwipeHint(null);
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    g.active = false;
    setSwipeHint(null);

    if (g.axis !== 'horizontal') return;

    const dx = g.lastDx;
    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = Math.abs(dx) / elapsed;
    const triggered = Math.abs(dx) >= 54 || (Math.abs(dx) >= 28 && velocity >= 0.35);

    const currentIdx = categories.indexOf(activeCategory);
    const nextIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;

    if (triggered && currentIdx !== -1 && nextIdx >= 0 && nextIdx < categories.length) {
      resetTrackTransform(false);
      onSelectCategory(categories[nextIdx]);
    } else {
      resetTrackTransform(true);
    }
  };

  const animClass =
    animState.direction === 'right'
      ? 'animate-category-from-right'
      : animState.direction === 'left'
        ? 'animate-category-from-left'
        : '';

  return (
    <div
      ref={scrollContainerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`touch-pan-y overflow-x-hidden relative ${className}`}
    >
      {/* Subtle Next/Prev Category Hint Pill During Horizontal Swipe */}
      {swipeHint && (
        <div
          aria-live="polite"
          className={`pointer-events-none sticky top-3 z-30 h-0 overflow-visible flex ${
            swipeHint.side === 'right' ? 'justify-end pr-3' : 'justify-start pl-3'
          }`}
        >
          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold shadow-md border flex items-center gap-1 transition-colors ${
              swipeHint.ready
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                : 'bg-[var(--bg-surface)]/95 text-[var(--text-primary)] border-[var(--border-strong)]'
            }`}
          >
            {swipeHint.side === 'left' && <ChevronLeft className="w-3.5 h-3.5" />}
            <span>{swipeHint.label}</span>
            {swipeHint.side === 'right' && <ChevronRight className="w-3.5 h-3.5" />}
          </div>
        </div>
      )}

      <div ref={trackRef} className="min-h-full">
        <div key={animState.key} className={animClass}>
          {children}
        </div>
      </div>
    </div>
  );
};
