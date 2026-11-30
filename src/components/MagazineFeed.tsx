import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Bookmark, BookmarkCheck, FolderPlus, Share2 } from 'lucide-react';
import { Article, FeedDensity } from '../types/news';
import { ArticleImage } from './ArticleImage';
import { SourceFavicon } from './SourceFavicon';

interface MagazineFeedProps {
  articles: Article[];
  feedSiteUrls?: Record<string, string>;
  selectedArticleId: string | null;
  onSelectArticle: (article: Article) => void;
  onToggleSaveOffline: (article: Article, e: React.MouseEvent) => void;
  onAddToMagazine?: (article: Article, e: React.MouseEvent) => void;
  onShareArticle?: (article: Article, e: React.MouseEvent) => void;
  density: FeedDensity;
  matchReasons?: Record<string, string[]>;
  isSplitView: boolean;
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - Date.parse(isoDate);
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface CardMetaProps {
  article: Article;
  sourceUrl?: string;
  reasons?: string[];
  onToggleSave: (e: React.MouseEvent) => void;
  onAddToMagazine?: (e: React.MouseEvent) => void;
  onShareArticle?: (e: React.MouseEvent) => void;
}

const CardMeta: React.FC<CardMetaProps> = ({
  article,
  sourceUrl,
  reasons,
  onToggleSave,
  onAddToMagazine,
  onShareArticle,
}) => (
  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
    <div className="flex items-center gap-1.5 min-w-0 truncate tabular-nums">
      <SourceFavicon
        siteUrl={sourceUrl}
        fallbackUrl={article.link}
        title={article.feedTitle}
        kind={article.videoProvider === 'youtube' ? 'video' : 'news'}
        size="xs"
      />
      <span className="font-medium text-[var(--text-secondary)] truncate">{article.feedTitle}</span>
      <span aria-hidden="true">·</span>
      <span className="shrink-0">{formatRelativeTime(article.publishedAt)}</span>
      <span aria-hidden="true">·</span>
      <span className="shrink-0">{article.readingTimeMinutes} min</span>
      {reasons && reasons.length > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span className="text-[var(--accent)] font-medium truncate">{reasons[0]}</span>
        </>
      )}
    </div>
    <div className="flex items-center shrink-0 -mr-1.5">
      {onAddToMagazine && (
        <button
          type="button"
          onClick={onAddToMagazine}
          aria-label="Add story to custom magazine"
          title="Add to Magazine"
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
        >
          <FolderPlus className="w-3.5 h-3.5" />
        </button>
      )}
      {onShareArticle && (
        <button
          type="button"
          onClick={onShareArticle}
          aria-label="Share story"
          title="Share story"
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={onToggleSave}
        aria-label={article.savedOffline ? 'Remove from saved reading' : 'Save story'}
        title={article.savedOffline ? 'Saved' : 'Save story'}
        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
      >
        {article.savedOffline ? (
          <BookmarkCheck className="w-4 h-4 text-[var(--accent)]" />
        ) : (
          <Bookmark className="w-4 h-4" />
        )}
      </button>
    </div>
  </div>
);

export const MagazineFeed: React.FC<MagazineFeedProps> = ({
  articles,
  feedSiteUrls = {},
  selectedArticleId,
  onSelectArticle,
  onToggleSaveOffline,
  onAddToMagazine,
  onShareArticle,
  density,
  matchReasons = {},
  isSplitView,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollParentRef = useRef<HTMLElement | null>(null);
  const [showJumpToTop, setShowJumpToTop] = useState(false);

  useEffect(() => {
    if (!isSplitView || !selectedArticleId || !containerRef.current) return;
    const raf = requestAnimationFrame(() => {
      const target = containerRef.current?.querySelector<HTMLElement>(
        `[data-article-id="${CSS.escape(selectedArticleId)}"]`
      );
      target?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [isSplitView, selectedArticleId]);

  // Track whether the list has scrolled down and the top 3 articles are no longer visible
  useEffect(() => {
    const root = containerRef.current;
    if (!root) {
      setShowJumpToTop(false);
      return;
    }

    let scroller: HTMLElement | null = root.parentElement;
    while (scroller && scroller !== document.body) {
      const style = window.getComputedStyle(scroller);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        break;
      }
      scroller = scroller.parentElement;
    }
    if (!scroller || scroller === document.body) {
      scroller = root.parentElement;
    }
    scrollParentRef.current = scroller;
    if (!scroller) return;

    let rafId = 0;
    const updateVisibility = () => {
      rafId = 0;
      if (!containerRef.current || !scrollParentRef.current) {
        setShowJumpToTop(false);
        return;
      }
      if (scrollParentRef.current.scrollTop <= 0) {
        setShowJumpToTop(false);
        return;
      }
      const cards = containerRef.current.querySelectorAll<HTMLElement>('[data-article-id]');
      if (cards.length < 3) {
        setShowJumpToTop(false);
        return;
      }
      const scrollerTop = scrollParentRef.current.getBoundingClientRect().top;
      const topThreeHidden =
        cards[0].getBoundingClientRect().bottom <= scrollerTop + 2 &&
        cards[1].getBoundingClientRect().bottom <= scrollerTop + 2 &&
        cards[2].getBoundingClientRect().bottom <= scrollerTop + 2;
      setShowJumpToTop(topThreeHidden);
    };

    const scheduleCheck = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(updateVisibility);
    };

    updateVisibility();
    scroller.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scroller?.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', scheduleCheck);
    };
  }, [articles, density, isSplitView]);

  const handleJumpToTop = useCallback(() => {
    scrollParentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (articles.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
        <p className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-2">
          No stories match this view
        </p>
        <p className="text-sm text-[var(--text-muted)] max-w-sm">
          Try clearing your search filter, enabling more RSS feeds, or adjusting your interest topics.
        </p>
      </div>
    );
  }

  // Chunk articles for magazine mosaic
  const chunks: Article[][] = [];
  for (let i = 0; i < articles.length; i += 7) {
    chunks.push(articles.slice(i, i + 7));
  }

  const listContent =
    density === 'headlines' ? (
      <div className="divide-y divide-[var(--border-hairline)] px-4 sm:px-6 pb-20 md:pb-8">
        {articles.map((article) => {
          const isSelected = selectedArticleId === article.id;
          return (
            <article
              key={article.id}
              data-article-id={article.id}
              onClick={() => onSelectArticle(article)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArticle(article);
                }
              }}
              className={`py-3.5 px-3 -mx-3 rounded-xl cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                isSelected
                  ? 'bg-[var(--accent-soft)]'
                  : 'hover:bg-[var(--bg-hover)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3
                    className={`font-editorial text-base font-semibold leading-snug text-balance mb-1 ${
                      article.isRead && !isSelected
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {article.title}
                  </h3>
                  <CardMeta
                    article={article}
                    sourceUrl={feedSiteUrls[article.feedId]}
                    reasons={matchReasons[article.id]}
                    onToggleSave={(e) => onToggleSaveOffline(article, e)}
                    onAddToMagazine={onAddToMagazine ? (e) => onAddToMagazine(article, e) : undefined}
                    onShareArticle={onShareArticle ? (e) => onShareArticle(article, e) : undefined}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    ) : density === 'compact' ? (
      <div
        className={`grid gap-3 px-4 sm:px-5 py-4 pb-20 md:pb-8 ${
          isSplitView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {articles.map((article) => {
          const isSelected = selectedArticleId === article.id;
          return (
            <article
              key={article.id}
              data-article-id={article.id}
              onClick={() => onSelectArticle(article)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArticle(article);
                }
              }}
              className={`group flex gap-3.5 p-3 rounded-xl border cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                isSelected
                  ? 'bg-[var(--bg-surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <h3
                    className={`font-editorial text-[15px] font-semibold leading-snug line-clamp-2 mb-1.5 ${
                      article.isRead && !isSelected
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {article.title}
                  </h3>
                </div>
                <CardMeta
                  article={article}
                  sourceUrl={feedSiteUrls[article.feedId]}
                  reasons={matchReasons[article.id]}
                  onToggleSave={(e) => onToggleSaveOffline(article, e)}
                  onAddToMagazine={onAddToMagazine ? (e) => onAddToMagazine(article, e) : undefined}
                  onShareArticle={onShareArticle ? (e) => onShareArticle(article, e) : undefined}
                />
              </div>
              <div className="w-22 h-20 rounded-lg overflow-hidden shrink-0">
                <ArticleImage
                  src={article.imageUrl}
                  alt={article.title}
                  category={article.feedCategory}
                  sourceName={article.feedTitle}
                  className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="px-4 sm:px-5 py-4 pb-20 md:pb-8 space-y-5">
      {chunks.map((chunk, chunkIdx) => {
        const lead = chunk[0];
        const mediumPair = chunk.slice(1, 3);
        const compactTiles = chunk.slice(3, 6);
        const spotlight = chunk[6];

        return (
          <section key={lead.id + chunkIdx} className="space-y-4">
            {/* Slot 0: Lead Cover Story (Large 16:9 visual anchor) */}
            {lead && (
              <article
                data-article-id={lead.id}
                onClick={() => onSelectArticle(lead)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectArticle(lead);
                  }
                }}
                className={`group rounded-2xl overflow-hidden border cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  selectedArticleId === lead.id
                    ? 'bg-[var(--bg-surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden">
                  <ArticleImage
                    src={lead.imageUrl}
                    alt={lead.title}
                    category={lead.feedCategory}
                    sourceName={lead.feedTitle}
                    className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 text-white">
                    <div className="flex items-center gap-2 text-xs text-white/80 mb-1.5 tabular-nums">
                      <SourceFavicon
                        siteUrl={feedSiteUrls[lead.feedId]}
                        fallbackUrl={lead.link}
                        title={lead.feedTitle}
                        kind={lead.videoProvider === 'youtube' ? 'video' : 'news'}
                        size="sm"
                      />
                      <span className="font-semibold text-white">{lead.feedTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lead.feedCategory}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(lead.publishedAt)}</span>
                    </div>
                    <h2 className="font-editorial text-xl sm:text-2xl font-semibold leading-tight text-balance text-white">
                      {lead.title}
                    </h2>
                  </div>
                </div>
                <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                  <p className="text-sm text-[var(--text-secondary)] line-clamp-2 flex-1">
                    {lead.excerpt || 'Tap to read the full story.'}
                  </p>
                  <div className="flex items-center shrink-0">
                    {onAddToMagazine && (
                      <button
                        type="button"
                        onClick={(e) => onAddToMagazine(lead, e)}
                        aria-label="Add story to custom magazine"
                        title="Add to Magazine"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
                      >
                        <FolderPlus className="w-4 h-4" />
                      </button>
                    )}
                    {onShareArticle && (
                      <button
                        type="button"
                        onClick={(e) => onShareArticle(lead, e)}
                        aria-label="Share story"
                        title="Share story"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => onToggleSaveOffline(lead, e)}
                      aria-label={lead.savedOffline ? 'Remove from saved reading' : 'Save story'}
                      title={lead.savedOffline ? 'Saved' : 'Save story'}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      {lead.savedOffline ? (
                        <BookmarkCheck className="w-4 h-4 text-[var(--accent)]" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* Slots 1 & 2: Medium editorial cards */}
            {mediumPair.length > 0 && (
              <div className={`grid gap-3.5 ${isSplitView ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-2'}`}>
                {mediumPair.map((article) => {
                  const isSelected = selectedArticleId === article.id;
                  return (
                    <article
                      key={article.id}
                      data-article-id={article.id}
                      onClick={() => onSelectArticle(article)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectArticle(article);
                        }
                      }}
                      className={`group flex flex-col rounded-xl overflow-hidden border cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                        isSelected
                          ? 'bg-[var(--bg-surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden">
                        <ArticleImage
                          src={article.imageUrl}
                          alt={article.title}
                          category={article.feedCategory}
                          sourceName={article.feedTitle}
                          className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <h3
                          className={`font-editorial text-[15px] sm:text-base font-semibold leading-snug line-clamp-3 text-balance ${
                            article.isRead && !isSelected
                              ? 'text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {article.title}
                        </h3>
                        <CardMeta
                          article={article}
                          sourceUrl={feedSiteUrls[article.feedId]}
                          reasons={matchReasons[article.id]}
                          onToggleSave={(e) => onToggleSaveOffline(article, e)}
                          onAddToMagazine={onAddToMagazine ? (e) => onAddToMagazine(article, e) : undefined}
                          onShareArticle={onShareArticle ? (e) => onShareArticle(article, e) : undefined}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Slots 3, 4, 5: Compact Palabre Horizontal Tiles (Small square/4:3 thumbnail for high density) */}
            {compactTiles.length > 0 && (
              <div
                className={`grid gap-3 ${
                  isSplitView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
                }`}
              >
                {compactTiles.map((article) => {
                  const isSelected = selectedArticleId === article.id;
                  return (
                    <article
                      key={article.id}
                      data-article-id={article.id}
                      onClick={() => onSelectArticle(article)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectArticle(article);
                        }
                      }}
                      className={`group flex items-stretch gap-3 p-3 rounded-xl border cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                        isSelected
                          ? 'bg-[var(--bg-surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                        <div>
                          <h3
                            className={`font-editorial text-[15px] font-semibold leading-snug line-clamp-2 ${
                              article.isRead && !isSelected
                                ? 'text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {article.title}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] line-clamp-1 mt-1">
                            {article.excerpt}
                          </p>
                        </div>
                        <CardMeta
                          article={article}
                          sourceUrl={feedSiteUrls[article.feedId]}
                          reasons={matchReasons[article.id]}
                          onToggleSave={(e) => onToggleSaveOffline(article, e)}
                          onAddToMagazine={onAddToMagazine ? (e) => onAddToMagazine(article, e) : undefined}
                          onShareArticle={onShareArticle ? (e) => onShareArticle(article, e) : undefined}
                        />
                      </div>
                      <div className="w-20 h-20 sm:w-24 sm:h-20 rounded-lg overflow-hidden shrink-0 self-center">
                        <ArticleImage
                          src={article.imageUrl}
                          alt={article.title}
                          category={article.feedCategory}
                          sourceName={article.feedTitle}
                          className="w-full h-full group-hover:scale-[1.04] transition-transform duration-200"
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Slot 6: Asymmetric Wide Feature */}
            {spotlight && (
              <article
                data-article-id={spotlight.id}
                onClick={() => onSelectArticle(spotlight)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectArticle(spotlight);
                  }
                }}
                className={`group grid rounded-xl overflow-hidden border cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  isSplitView ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'
                } ${
                  selectedArticleId === spotlight.id
                    ? 'bg-[var(--bg-surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  className={
                    isSplitView
                      ? 'xl:col-span-5 aspect-[16/10] xl:aspect-auto xl:h-full overflow-hidden'
                      : 'sm:col-span-5 aspect-[16/10] sm:aspect-auto sm:h-full overflow-hidden'
                  }
                >
                  <ArticleImage
                    src={spotlight.imageUrl}
                    alt={spotlight.title}
                    category={spotlight.feedCategory}
                    sourceName={spotlight.feedTitle}
                    className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                  />
                </div>
                <div
                  className={`${
                    isSplitView ? 'xl:col-span-7' : 'sm:col-span-7'
                  } p-4 flex flex-col justify-between gap-3`}
                >
                  <div>
                    <h3
                      className={`font-editorial text-lg font-semibold leading-snug text-balance mb-1.5 ${
                        spotlight.isRead && selectedArticleId !== spotlight.id
                          ? 'text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {spotlight.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] line-clamp-2">
                      {spotlight.excerpt}
                    </p>
                  </div>
                  <CardMeta
                    article={spotlight}
                    sourceUrl={feedSiteUrls[spotlight.feedId]}
                    reasons={matchReasons[spotlight.id]}
                    onToggleSave={(e) => onToggleSaveOffline(spotlight, e)}
                    onAddToMagazine={onAddToMagazine ? (e) => onAddToMagazine(spotlight, e) : undefined}
                    onShareArticle={onShareArticle ? (e) => onShareArticle(spotlight, e) : undefined}
                  />
                </div>
              </article>
            )}
          </section>
        );
      })}
    </div>
    );

  return (
    <div ref={containerRef} className="relative">
      {listContent}

      {showJumpToTop && (
        <div className="pointer-events-none sticky bottom-[72px] md:bottom-6 z-30 flex justify-center h-0 overflow-visible">
          <button
            type="button"
            onClick={handleJumpToTop}
            aria-label="Jump to top of article list"
            title="Jump to top"
            className="pointer-events-auto -translate-y-full h-11 px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-lg border border-white/15 flex items-center gap-1.5 text-xs font-semibold hover:opacity-95 active:scale-95 transition-[transform,opacity] duration-150"
          >
            <ArrowUp className="w-4 h-4" />
            <span>Jump to top</span>
          </button>
        </div>
      )}
    </div>
  );
};
