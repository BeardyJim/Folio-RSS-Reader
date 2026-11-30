import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderPlus,
  RotateCw,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { AppearanceSettings, Article } from '../types/news';
import { formatRelativeTime } from './MagazineFeed';

interface ArticleReaderProps {
  article: Article | null;
  appearance: AppearanceSettings;
  isSplitView: boolean;
  isOnline: boolean;
  onBackToFeed?: () => void;
  onToggleSaveOffline: (article: Article) => void;
  onExtractFullStory: (article: Article) => Promise<Article | void>;
  onBoostFeed: (article: Article) => void;
  onAddToMagazine?: (article: Article) => void;
  onShareArticle?: (article: Article) => void;
  onRemoveFromMagazine?: () => Promise<void>;
  onPrevArticle?: () => void;
  onNextArticle?: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}

const SCROLL_STORAGE_KEY = 'folio_reader_scroll_v1';
const SUMMARY_STORAGE_KEY = 'folio_ai_summaries_v1';
const MAX_STORED_SCROLL_ITEMS = 250;
const MAX_STORED_SUMMARIES = 150;

// Session-level deduplication and in-memory cache so unfolding/re-visiting does not repeat auto-fetches
const attemptedExtractIds = new Set<string>();
const attemptedSummaryIds = new Set<string>();
const extractedArticleCache = new Map<string, Article>();

function isYouTubeUrl(article: Article): boolean {
  if (article.videoProvider === 'youtube') return true;
  return /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(article.link);
}

function readScrollMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getSavedScrollPercent(articleId: string): number {
  const map = readScrollMap();
  const val = map[articleId];
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.min(100, Math.max(0, Math.round(val)))
    : 0;
}

function persistScrollPercent(articleId: string, percent: number): void {
  try {
    const map = readScrollMap();
    delete map[articleId];
    map[articleId] = Math.min(100, Math.max(0, Math.round(percent)));
    const keys = Object.keys(map);
    if (keys.length > MAX_STORED_SCROLL_ITEMS) {
      const excess = keys.length - MAX_STORED_SCROLL_ITEMS;
      for (let i = 0; i < excess; i++) {
        delete map[keys[i]];
      }
    }
    localStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

function readSummaryMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(SUMMARY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getSavedSummary(articleId: string): string[] | null {
  const map = readSummaryMap();
  const val = map[articleId];
  return Array.isArray(val) && val.length > 0 ? val : null;
}

function persistSummary(articleId: string, bullets: string[]): void {
  try {
    const map = readSummaryMap();
    delete map[articleId];
    map[articleId] = bullets;
    const keys = Object.keys(map);
    if (keys.length > MAX_STORED_SUMMARIES) {
      const excess = keys.length - MAX_STORED_SUMMARIES;
      for (let i = 0; i < excess; i++) {
        delete map[keys[i]];
      }
    }
    localStorage.setItem(SUMMARY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota failures
  }
}

const TLDR_FALLBACK_ERROR = 'Unable to load TL;DR right now. Please try again.';
const TLDR_TIMEOUT_ERROR = "Sorry, the TL;DR summary isn't available right now.";

class SummaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SummaryError';
  }
}

async function requestAiSummary(target: Article, signal?: AbortSignal): Promise<string[]> {
  const blockText = target.contentBlocks
    .map((b) => (b.text ? b.text : b.items ? b.items.join(' ') : ''))
    .filter(Boolean)
    .join('\n\n');
  const content = (target.plainText || blockText || target.excerpt || '').trim();

  const res = await fetch('/api/article/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      title: target.title,
      source: target.feedTitle,
      url: target.link,
      content,
    }),
  });

  let data: { bullets?: string[] } | null = null;
  try {
    data = (await res.json()) as { bullets?: string[] };
  } catch {
    throw new SummaryError(TLDR_FALLBACK_ERROR);
  }

  if (!res.ok || !Array.isArray(data?.bullets) || data.bullets.length === 0) {
    if (res.status === 400) {
      throw new SummaryError('Not enough article text to generate a TL;DR.');
    }
    throw new SummaryError(TLDR_FALLBACK_ERROR);
  }
  return data.bullets;
}

export const ArticleReader: React.FC<ArticleReaderProps> = ({
  article,
  appearance,
  isSplitView,
  isOnline,
  onBackToFeed,
  onToggleSaveOffline,
  onExtractFullStory,
  onBoostFeed,
  onAddToMagazine,
  onShareArticle,
  onRemoveFromMagazine,
  onPrevArticle,
  onNextArticle,
  hasPrev,
  hasNext,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoringRef = useRef(false);
  const articleRef = useRef<Article | null>(article);
  articleRef.current = article;

  const [progress, setProgress] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractFailed, setExtractFailed] = useState(false);
  const [extractedOverride, setExtractedOverride] = useState<Article | null>(null);
  const [copied, setCopied] = useState(false);
  const [summaryBullets, setSummaryBullets] = useState<string[] | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [showWaitApology, setShowWaitApology] = useState(false);
  const summaryAbortRef = useRef<AbortController | null>(null);
  const tldrTimedOutRef = useRef(false);
  const tldrTimersRef = useRef<{ wait5?: number; timeout10?: number }>({});

  const clearTldrTimers = useCallback(() => {
    if (tldrTimersRef.current.wait5 !== undefined) {
      window.clearTimeout(tldrTimersRef.current.wait5);
      tldrTimersRef.current.wait5 = undefined;
    }
    if (tldrTimersRef.current.timeout10 !== undefined) {
      window.clearTimeout(tldrTimersRef.current.timeout10);
      tldrTimersRef.current.timeout10 = undefined;
    }
  }, []);

  const startTldrTimers = useCallback(
    (isStillValid: () => boolean) => {
      clearTldrTimers();
      tldrTimedOutRef.current = false;
      setShowWaitApology(false);

      tldrTimersRef.current.wait5 = window.setTimeout(() => {
        if (!isStillValid()) return;
        setShowWaitApology(true);
      }, 5000);

      tldrTimersRef.current.timeout10 = window.setTimeout(() => {
        if (!isStillValid()) return;
        tldrTimedOutRef.current = true;
        summaryAbortRef.current?.abort();
        setShowWaitApology(false);
        setIsSummarizing(false);
        setSummaryError(TLDR_TIMEOUT_ERROR);
      }, 10000);
    },
    [clearTldrTimers]
  );

  const displayArticle = useMemo(() => {
    if (!article) return null;
    const cached =
      extractedOverride && extractedOverride.id === article.id
        ? extractedOverride
        : extractedArticleCache.get(article.id);
    if (cached && cached.fullTextExtracted) {
      return {
        ...article,
        contentBlocks: cached.contentBlocks,
        plainText: cached.plainText || article.plainText,
        author: article.author || cached.author,
        imageUrl: article.imageUrl || cached.imageUrl,
        readingTimeMinutes: cached.readingTimeMinutes || article.readingTimeMinutes,
        fullTextExtracted: true,
      };
    }
    return article;
  }, [article, extractedOverride]);

  // Restore scroll position and cached summary when article or split mode changes
  useEffect(() => {
    const articleId = article?.id;
    setSummaryError(null);
    setShowWaitApology(false);
    setExtractFailed(false);
    setSummaryBullets(articleId ? getSavedSummary(articleId) : null);

    if (!articleId) {
      setProgress(0);
      return;
    }

    const savedPct = getSavedScrollPercent(articleId);
    setProgress(savedPct);

    const el = scrollRef.current;
    if (!el) return;

    if (savedPct <= 0) {
      el.scrollTop = 0;
      return;
    }

    restoringRef.current = true;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const target = scrollRef.current;
        if (target) {
          const max = target.scrollHeight - target.clientHeight;
          if (max > 0) {
            target.scrollTop = Math.round((savedPct / 100) * max);
          }
        }
        setTimeout(() => {
          restoringRef.current = false;
        }, 80);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      restoringRef.current = false;
    };
  }, [article?.id, isSplitView]);

  // Automatically load full article contents and 3-bullet AI summary when opening an article
  useEffect(() => {
    const current = articleRef.current;
    if (!current) {
      clearTldrTimers();
      setIsExtracting(false);
      setIsSummarizing(false);
      setShowWaitApology(false);
      return;
    }

    const articleId = current.id;
    let cancelled = false;
    const controller = new AbortController();
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = controller;

    const autoLoadStoryAndSummary = async () => {
      let targetArticle = extractedArticleCache.get(articleId) || current;

      const existingSummary = getSavedSummary(articleId);
      const willAttemptSummary =
        !appearance.excludeAiFeatures &&
        !existingSummary &&
        isOnline &&
        !attemptedSummaryIds.has(articleId);

      if (willAttemptSummary) {
        startTldrTimers(() => !cancelled && articleRef.current?.id === articleId);
      } else {
        clearTldrTimers();
        setShowWaitApology(false);
      }

      const shouldExtract =
        isOnline &&
        !current.fullTextExtracted &&
        !isYouTubeUrl(current) &&
        !attemptedExtractIds.has(articleId);

      if (shouldExtract) {
        attemptedExtractIds.add(articleId);
        setIsExtracting(true);
        setExtractFailed(false);
        try {
          const extracted = await onExtractFullStory(current);
          if (extracted && extracted.fullTextExtracted) {
            targetArticle = extracted;
            extractedArticleCache.set(articleId, extracted);
            if (!cancelled) {
              setExtractedOverride(extracted);
            }
          } else if (!cancelled) {
            setExtractFailed(true);
          }
        } catch {
          if (!cancelled) {
            setExtractFailed(true);
          }
        } finally {
          if (!cancelled) {
            setIsExtracting(false);
          }
        }
      } else {
        setIsExtracting(false);
      }

      if (cancelled || appearance.excludeAiFeatures) {
        clearTldrTimers();
        if (!cancelled && appearance.excludeAiFeatures) {
          setIsSummarizing(false);
          setShowWaitApology(false);
          setSummaryError(null);
        }
        return;
      }

      if (existingSummary) {
        clearTldrTimers();
        setShowWaitApology(false);
        setSummaryBullets(existingSummary);
        setIsSummarizing(false);
        return;
      }

      if (tldrTimedOutRef.current) {
        setIsSummarizing(false);
        return;
      }

      if (!isOnline || attemptedSummaryIds.has(articleId)) {
        clearTldrTimers();
        setShowWaitApology(false);
        setIsSummarizing(false);
        return;
      }

      attemptedSummaryIds.add(articleId);
      setIsSummarizing(true);
      setSummaryError(null);

      try {
        const bullets = await requestAiSummary(targetArticle, controller.signal);
        clearTldrTimers();
        persistSummary(articleId, bullets);
        if (!cancelled && !tldrTimedOutRef.current) {
          setShowWaitApology(false);
          setSummaryBullets(bullets);
        }
      } catch (err) {
        clearTldrTimers();
        if (!cancelled) {
          setShowWaitApology(false);
          if (!tldrTimedOutRef.current && !(err instanceof DOMException && err.name === 'AbortError')) {
            setSummaryError(
              err instanceof SummaryError ? err.message : TLDR_FALLBACK_ERROR
            );
          }
        }
      } finally {
        if (!cancelled) {
          setIsSummarizing(false);
        }
      }
    };

    void autoLoadStoryAndSummary();

    return () => {
      cancelled = true;
      controller.abort();
      clearTldrTimers();
    };
  }, [article?.id, isOnline, onExtractFullStory, appearance.excludeAiFeatures, clearTldrTimers, startTldrTimers]);

  const handleRegenerateSummary = useCallback(async () => {
    const target = displayArticle;
    if (!target || isSummarizing || appearance.excludeAiFeatures) return;
    if (!isOnline) {
      setSummaryError('Connect to the internet to generate a TL;DR.');
      return;
    }
    const currentId = target.id;
    const controller = new AbortController();
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = controller;

    setIsSummarizing(true);
    setSummaryError(null);
    startTldrTimers(() => articleRef.current?.id === currentId && !controller.signal.aborted);

    try {
      const bullets = await requestAiSummary(target, controller.signal);
      clearTldrTimers();
      persistSummary(currentId, bullets);
      if (articleRef.current?.id === currentId && !tldrTimedOutRef.current) {
        setShowWaitApology(false);
        setSummaryBullets(bullets);
      }
    } catch (err) {
      clearTldrTimers();
      if (articleRef.current?.id === currentId) {
        setShowWaitApology(false);
        if (!tldrTimedOutRef.current && !(err instanceof DOMException && err.name === 'AbortError')) {
          setSummaryError(
            err instanceof SummaryError ? err.message : TLDR_FALLBACK_ERROR
          );
        }
      }
    } finally {
      if (articleRef.current?.id === currentId) {
        setIsSummarizing(false);
      }
    }
  }, [displayArticle, isOnline, isSummarizing, appearance.excludeAiFeatures, clearTldrTimers, startTldrTimers]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !displayArticle || restoringRef.current) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) {
      setProgress(0);
      return;
    }
    const nextPct = Math.min(100, Math.max(0, Math.round((el.scrollTop / max) * 100)));
    setProgress(nextPct);
    persistScrollPercent(displayArticle.id, nextPct);
  };

  const handleRetryExtract = async () => {
    if (!displayArticle || isExtracting || !isOnline) return;
    setIsExtracting(true);
    setExtractFailed(false);
    try {
      const extracted = await onExtractFullStory(displayArticle);
      if (extracted && extracted.fullTextExtracted) {
        extractedArticleCache.set(displayArticle.id, extracted);
        setExtractedOverride(extracted);
      } else {
        setExtractFailed(true);
      }
    } catch {
      setExtractFailed(true);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!displayArticle) return;
    try {
      await navigator.clipboard.writeText(displayArticle.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!displayArticle) {
    return (
      <div className="h-full flex flex-col items-center justify-center px-8 text-center bg-[var(--bg-canvas)]">
        <p className="font-editorial text-2xl font-medium text-[var(--text-primary)] mb-2">
          Select a story to read
        </p>
        <p className="text-sm text-[var(--text-muted)] max-w-md">
          Choose any headline on the left pane to open the full editorial view here, or save stories for offline reading.
        </p>
      </div>
    );
  }

  const fontSizeClass =
    appearance.fontSize === 'sm'
      ? 'text-[15px]'
      : appearance.fontSize === 'lg'
        ? 'text-[18px]'
        : appearance.fontSize === 'xl'
          ? 'text-[20px]'
          : 'text-[16.5px]';

  const leadingClass =
    appearance.lineHeight === 'compact'
      ? 'leading-relaxed'
      : appearance.lineHeight === 'relaxed'
        ? 'leading-loose'
        : 'leading-[1.75]';

  const bodyFontClass = appearance.fontFace === 'editorial' ? 'font-reader-serif' : 'font-sans-ui';

  return (
    <div className="h-full flex flex-col bg-[var(--bg-surface)] relative">
      {/* Top Reading Progress Bar */}
      <div
        role="progressbar"
        aria-label="Article reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="w-full h-[3px] bg-[var(--bg-subtle)] shrink-0 z-30 overflow-hidden"
      >
        <div
          className="h-full bg-[var(--accent)] transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Reader Sticky Action Bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-4 sm:px-6 h-13 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          {!isSplitView && onBackToFeed && (
            <button
              type="button"
              onClick={onBackToFeed}
              className="min-h-[40px] px-2.5 -ml-2 flex items-center gap-1.5 rounded-lg text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Feed</span>
            </button>
          )}
          <span className="text-xs font-medium text-[var(--text-muted)] truncate tabular-nums">
            {displayArticle.feedTitle} · {displayArticle.feedCategory}
            {progress > 0 ? ` · ${progress}%` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSaveOffline(displayArticle)}
            className={`min-h-[38px] px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              displayArticle.savedOffline
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {displayArticle.savedOffline ? (
              <>
                <BookmarkCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Saved Offline</span>
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                <span className="hidden sm:inline">Save Offline</span>
              </>
            )}
          </button>

          {onAddToMagazine && (
            <button
              type="button"
              onClick={() => onAddToMagazine(displayArticle)}
              className="min-h-[38px] px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              title="Add story to custom magazine"
            >
              <FolderPlus className="w-4 h-4" />
              <span className="hidden lg:inline">Magazine</span>
            </button>
          )}

          {onRemoveFromMagazine && (
            <button
              type="button"
              onClick={onRemoveFromMagazine}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-[var(--bg-subtle)] transition-colors"
              title="Remove story from this magazine"
              aria-label="Remove story from this magazine"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onBoostFeed(displayArticle)}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
              displayArticle.liked
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
            title="Show more stories like this"
            aria-label="Boost similar stories"
          >
            <ThumbsUp className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (onShareArticle) {
                onShareArticle(displayArticle);
              } else {
                handleCopyLink();
              }
            }}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors"
            title="Share story"
            aria-label="Share story"
          >
            {copied ? <Check className="w-4 h-4 text-[var(--accent)]" /> : <Share2 className="w-4 h-4" />}
          </button>

          <a
            href={displayArticle.link}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors"
            title="Open original webpage"
            aria-label="Open original webpage"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Scrollable Story Canvas */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-5 sm:px-7 lg:px-10 py-6 sm:py-7 pb-24 md:pb-12"
      >
        <div className="max-w-[66ch] mx-auto">
          {/* Editorial Kicker */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] mb-3 tabular-nums">
            <span className="font-semibold text-[var(--accent)]">{displayArticle.feedTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{displayArticle.feedCategory}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(displayArticle.publishedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{displayArticle.readingTimeMinutes} min read</span>
            {displayArticle.savedOffline && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--text-secondary)]">Available offline</span>
              </>
            )}
          </div>

          {/* Headline */}
          <h1 className="font-editorial text-2xl sm:text-3xl lg:text-[34px] font-semibold leading-[1.18] tracking-tight text-[var(--text-primary)] text-balance mb-4">
            {displayArticle.title}
          </h1>

          {/* Byline & Date */}
          <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
            <span>
              {displayArticle.author
                ? `By ${displayArticle.author}`
                : `Published by ${displayArticle.feedTitle}`}
            </span>
            <time dateTime={displayArticle.publishedAt} className="tabular-nums">
              {new Date(displayArticle.publishedAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </time>
          </div>

          {(displayArticle.curatorNote || displayArticle.sharedByName) && (
            <div className="mb-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-sm text-[var(--text-secondary)]">
              {displayArticle.sharedByName && (
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] mb-1">
                  Shared by {displayArticle.sharedByName}
                </p>
              )}
              {!displayArticle.sharedByName && displayArticle.curatorNote && (
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] mb-1">
                  Curator Note
                </p>
              )}
              {displayArticle.curatorNote && (
                <p className="font-editorial italic text-[var(--text-primary)]">
                  {displayArticle.curatorNote}
                </p>
              )}
            </div>
          )}

          {/* AI 3-Bullet TL;DR at Top of Content (Auto-Loaded unless excluded in Options) */}
          {!appearance.excludeAiFeatures && (
          <div className="mb-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
                  TL;DR
                </span>
              </div>

              {summaryBullets ? (
                <button
                  type="button"
                  onClick={handleRegenerateSummary}
                  disabled={isSummarizing || !isOnline}
                  title="Regenerate TL;DR"
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1 disabled:opacity-50 shrink-0"
                >
                  <RotateCw className={`w-3 h-3 ${isSummarizing ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              ) : !summaryError && (isSummarizing || isExtracting) ? (
                <span className="text-[11px] font-medium text-[var(--text-muted)] shrink-0">
                  {isExtracting ? 'Reading story…' : 'Summarizing…'}
                </span>
              ) : summaryError && isOnline ? (
                <button
                  type="button"
                  onClick={handleRegenerateSummary}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-subtle)] flex items-center gap-1 shrink-0"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              ) : null}
            </div>

            {(isSummarizing || (isExtracting && !summaryBullets)) && !summaryBullets && !summaryError && (
              <div className="mt-3 space-y-2" aria-label="Generating TL;DR">
                <div className="h-3.5 w-11/12 rounded bg-[var(--bg-subtle)] animate-pulse" />
                <div className="h-3.5 w-10/12 rounded bg-[var(--bg-subtle)] animate-pulse" />
                <div className="h-3.5 w-9/12 rounded bg-[var(--bg-subtle)] animate-pulse" />
              </div>
            )}

            {showWaitApology && (isSummarizing || (isExtracting && !summaryBullets)) && !summaryError && (
              <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                Sorry for the wait — still putting together your TL;DR…
              </p>
            )}

            {summaryError && !isSummarizing && (
              <p className="mt-2.5 text-xs text-[var(--text-muted)]">{summaryError}</p>
            )}

            {summaryBullets && summaryBullets.length > 0 && (
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-secondary)]">
                {summaryBullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 leading-snug">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}

            {!summaryBullets && !isSummarizing && !isExtracting && !summaryError && !isOnline && (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Connect to the internet to load the TL;DR.
              </p>
            )}
          </div>
          )}

          {/* Subtle Full-Story Extraction Indicator */}
          {isExtracting && !displayArticle.fullTextExtracted && (
            <div className="mb-4 flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <RotateCw className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              <span>Loading full article contents…</span>
            </div>
          )}

          {/* Story Content Blocks (XSS-safe structured rendering) */}
          <div className={`${bodyFontClass} ${fontSizeClass} ${leadingClass} text-[var(--text-secondary)] space-y-4`}>
            {displayArticle.contentBlocks.length > 0 ? (
              displayArticle.contentBlocks.map((block, index) => {
                if (block.type === 'h2') {
                  return (
                    <h2
                      key={index}
                      className="font-editorial text-xl font-semibold text-[var(--text-primary)] pt-3"
                    >
                      {block.text}
                    </h2>
                  );
                }
                if (block.type === 'h3') {
                  return (
                    <h3
                      key={index}
                      className="font-editorial text-lg font-semibold text-[var(--text-primary)] pt-2"
                    >
                      {block.text}
                    </h3>
                  );
                }
                if (block.type === 'blockquote') {
                  return (
                    <blockquote
                      key={index}
                      className="py-4 my-5 border-y border-[var(--border-hairline)] font-editorial italic text-lg text-[var(--text-primary)]"
                    >
                      {block.text}
                    </blockquote>
                  );
                }
                if (block.type === 'list' && block.items) {
                  return (
                    <ul key={index} className="list-disc pl-5 space-y-1.5">
                      {block.items.map((item, liIdx) => (
                        <li key={liIdx}>{item}</li>
                      ))}
                    </ul>
                  );
                }
                if (block.type === 'image' && block.src) {
                  return (
                    <figure key={index} className="my-5">
                      <img
                        src={block.src}
                        alt={block.alt || displayArticle.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full rounded-xl max-h-[420px] object-cover bg-[var(--bg-subtle)]"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      {block.alt && (
                        <figcaption className="text-xs text-[var(--text-muted)] italic mt-2">
                          {block.alt}
                        </figcaption>
                      )}
                    </figure>
                  );
                }
                if (block.type === 'p' && block.text) {
                  const isFirstParagraph = index === 0 && appearance.fontFace === 'editorial';
                  return (
                    <p
                      key={index}
                      className={
                        isFirstParagraph
                          ? 'first-letter:text-5xl first-letter:font-editorial first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-[0.85] first-letter:text-[var(--text-primary)]'
                          : ''
                      }
                    >
                      {block.text}
                    </p>
                  );
                }
                return null;
              })
            ) : (
              <p>
                {displayArticle.excerpt ||
                  'Full text preview is not included in this RSS summary.'}
              </p>
            )}
          </div>

          {/* Bottom Story Actions & Prev/Next Navigation */}
          <div className="mt-10 pt-6 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {extractFailed && !displayArticle.fullTextExtracted && isOnline && (
                <button
                  type="button"
                  onClick={handleRetryExtract}
                  disabled={isExtracting}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-50"
                >
                  Retry Full Story
                </button>
              )}
              <a
                href={displayArticle.link}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Read on {displayArticle.feedTitle}
              </a>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrevArticle}
                disabled={!hasPrev}
                className="min-h-[40px] px-3 flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={onNextArticle}
                disabled={!hasNext}
                className="min-h-[40px] px-3 flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
