import { useEffect, useState } from 'react';
import { LayoutMode } from '../types/news';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function useFoldableLayout(layoutMode: LayoutMode) {
  const [isWideOrUnfolded, setIsWideOrUnfolded] = useState(false);
  const [hasHardwareSegments, setHasHardwareSegments] = useState(false);

  useEffect(() => {
    const update = () => {
      const dualSegmentQuery = window.matchMedia('(horizontal-viewport-segments: 2)');
      const legacySpanQuery = window.matchMedia('(spanning: single-fold-vertical)');
      const segmentsApi = (window.visualViewport as unknown as { segments?: unknown[] } | null)?.segments;
      const hwDual =
        dualSegmentQuery.matches ||
        legacySpanQuery.matches ||
        (Array.isArray(segmentsApi) && segmentsApi.length >= 2);

      // Detect unfolded book-style foldables (~580px+ wide & ~500px+ tall) as well as wide desktop/tablets,
      // while keeping standard phones in landscape (e.g. 844x390) in comfortable single-pane mode.
      const isUnfoldedFoldableOrTablet = window.innerWidth >= 580 && window.innerHeight >= 500;
      const isWideDesktop = window.innerWidth >= 900;

      setHasHardwareSegments(hwDual);
      setIsWideOrUnfolded(hwDual || isUnfoldedFoldableOrTablet || isWideDesktop);
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    const mql = window.matchMedia('(horizontal-viewport-segments: 2)');
    const spanMql = window.matchMedia('(spanning: single-fold-vertical)');
    mql.addEventListener?.('change', update);
    spanMql.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      mql.removeEventListener?.('change', update);
      spanMql.removeEventListener?.('change', update);
    };
  }, []);

  const isSplitView =
    layoutMode === 'split'
      ? true
      : layoutMode === 'single'
        ? false
        : isWideOrUnfolded;

  return {
    isSplitView,
    hasHardwareSegments,
    isMobileViewport: !isWideOrUnfolded,
  };
}
