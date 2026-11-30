import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Edit3,
  Globe,
  Lock,
  LogIn,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { magazineItemToArticle } from '../lib/cloudStore';
import { AppearanceSettings, Article, CustomMagazine, MagazineItem } from '../types/news';
import { ArticleImage } from './ArticleImage';
import { ArticleReader } from './ArticleReader';
import { MagazineFeed } from './MagazineFeed';

interface MagazinesViewProps {
  userMagazines: CustomMagazine[];
  publicMagazines: CustomMagazine[];
  openedMagazine: CustomMagazine | null;
  openedItems: MagazineItem[];
  loadingOpenedMagazine: boolean;
  appearance: AppearanceSettings;
  isSplitView: boolean;
  isOnline: boolean;
  savedArticleIds: Set<string>;
  onOpenMagazine: (magazine: CustomMagazine) => void;
  onCloseOpenedMagazine: () => void;
  onCreateMagazineClick: () => void;
  onEditMagazineClick: (magazine: CustomMagazine) => void;
  onDeleteMagazine: (magazine: CustomMagazine) => Promise<void>;
  onShareMagazine: (magazine: CustomMagazine) => void;
  onRemoveItemFromMagazine: (magazine: CustomMagazine, itemId: string) => Promise<void>;
  onToggleSaveOffline: (article: Article, e?: React.MouseEvent) => void;
  onExtractFullStory: (article: Article) => Promise<Article | void>;
  onBoostFeed: (article: Article) => void;
  onShareArticle: (article: Article) => void;
  onAddToMagazine: (article: Article) => void;
}

export const MagazinesView: React.FC<MagazinesViewProps> = ({
  userMagazines,
  publicMagazines,
  openedMagazine,
  openedItems,
  loadingOpenedMagazine,
  appearance,
  isSplitView,
  isOnline,
  savedArticleIds,
  onOpenMagazine,
  onCloseOpenedMagazine,
  onCreateMagazineClick,
  onEditMagazineClick,
  onDeleteMagazine,
  onShareMagazine,
  onRemoveItemFromMagazine,
  onToggleSaveOffline,
  onExtractFullStory,
  onBoostFeed,
  onShareArticle,
  onAddToMagazine,
}) => {
  const { user, authBusy, signInWithGoogle } = useFirebase();
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const issueArticles: Article[] = useMemo(
    () =>
      openedItems.map((item) => {
        const base = magazineItemToArticle(item);
        return {
          ...base,
          savedOffline: savedArticleIds.has(base.id),
        };
      }),
    [openedItems, savedArticleIds]
  );

  const effectiveSelectedId = useMemo(() => {
    if (issueArticles.length === 0) return null;
    if (selectedArticleId && issueArticles.some((a) => a.id === selectedArticleId)) {
      return selectedArticleId;
    }
    return isSplitView ? issueArticles[0].id : null;
  }, [issueArticles, selectedArticleId, isSplitView]);

  const selectedArticle = useMemo(
    () => issueArticles.find((a) => a.id === effectiveSelectedId) || null,
    [issueArticles, effectiveSelectedId]
  );

  const selectedIndex = useMemo(
    () => issueArticles.findIndex((a) => a.id === effectiveSelectedId),
    [issueArticles, effectiveSelectedId]
  );

  const communityMagazines = useMemo(() => {
    const ownedIds = new Set(userMagazines.map((m) => m.id));
    return publicMagazines.filter((m) => !ownedIds.has(m.id));
  }, [publicMagazines, userMagazines]);

  // Opened Custom Magazine Issue View (Foldable Dual-Pane or Single-Pane)
  if (openedMagazine) {
    const isOwner = Boolean(user && user.uid === openedMagazine.ownerId);

    return (
      <div className="h-full flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {/* Magazine Issue Masthead Bar */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setMobileReaderOpen(false);
                setSelectedArticleId(null);
                onCloseOpenedMagazine();
              }}
              className="min-h-[36px] px-2.5 -ml-1.5 flex items-center gap-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Magazines</span>
            </button>

            <div className="min-w-0">
              <h1 className="font-editorial text-lg sm:text-xl font-semibold text-[var(--text-primary)] truncate">
                {openedMagazine.title}
              </h1>
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums truncate">
                <span>Curated by {openedMagazine.ownerName}</span>
                <span aria-hidden="true">·</span>
                <span>{issueArticles.length} {issueArticles.length === 1 ? 'story' : 'stories'}</span>
                <span aria-hidden="true">·</span>
                <span>{openedMagazine.visibility === 'public' ? 'Public' : 'Private'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onShareMagazine(openedMagazine)}
              className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Magazine</span>
            </button>

            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => onEditMagazineClick(openedMagazine)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>

                {confirmDeleteId === openedMagazine.id ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteMagazine(openedMagazine);
                      setConfirmDeleteId(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                  >
                    Confirm Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(openedMagazine.id)}
                    aria-label="Delete magazine"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-red-500 hover:bg-[var(--bg-subtle)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Issue Stories Canvas */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {loadingOpenedMagazine ? (
            <div className="p-6 space-y-4 max-w-4xl mx-auto">
              <div className="h-48 rounded-2xl bg-[var(--bg-subtle)] animate-pulse" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-36 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                <div className="h-36 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
              </div>
            </div>
          ) : issueArticles.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <BookOpen className="w-10 h-10 text-[var(--text-muted)] opacity-50 mb-3" />
              <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)] mb-1">
                This magazine issue has no stories yet
              </h2>
              <p className="text-sm text-[var(--text-muted)] max-w-md">
                {openedMagazine.description ||
                  'Browse For You or All Stories and tap the Add to Magazine icon on any article to curate it here.'}
              </p>
            </div>
          ) : isSplitView ? (
            <div className="foldable-shell" data-split="true">
              <div className="foldable-left-pane w-[42%] lg:w-[44%] border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                {openedMagazine.description && (
                  <p className="px-5 pt-4 text-sm text-[var(--text-secondary)] font-editorial italic">
                    {openedMagazine.description}
                  </p>
                )}
                <MagazineFeed
                  articles={issueArticles}
                  selectedArticleId={effectiveSelectedId}
                  onSelectArticle={(art) => {
                    setSelectedArticleId(art.id);
                    setMobileReaderOpen(true);
                  }}
                  onToggleSaveOffline={onToggleSaveOffline}
                  onAddToMagazine={(art, e) => {
                    e.stopPropagation();
                    onAddToMagazine(art);
                  }}
                  onShareArticle={(art, e) => {
                    e.stopPropagation();
                    onShareArticle(art);
                  }}
                  density={appearance.feedDensity}
                  isSplitView={true}
                />
              </div>

              <div className="foldable-hinge-spacer" aria-hidden="true" />

              <div className="foldable-right-pane flex-1 min-w-0 bg-[var(--bg-surface)]">
                <ArticleReader
                  article={selectedArticle}
                  appearance={appearance}
                  isSplitView={true}
                  isOnline={isOnline}
                  onToggleSaveOffline={(art) => onToggleSaveOffline(art)}
                  onExtractFullStory={onExtractFullStory}
                  onBoostFeed={onBoostFeed}
                  onAddToMagazine={onAddToMagazine}
                  onShareArticle={onShareArticle}
                  onRemoveFromMagazine={
                    isOwner && selectedArticle
                      ? async () => {
                          const match = openedItems.find((i) => (i.articleId || i.id) === selectedArticle.id);
                          if (match) await onRemoveItemFromMagazine(openedMagazine, match.id);
                        }
                      : undefined
                  }
                  hasPrev={selectedIndex > 0}
                  hasNext={selectedIndex >= 0 && selectedIndex < issueArticles.length - 1}
                  onPrevArticle={() => {
                    if (selectedIndex > 0) setSelectedArticleId(issueArticles[selectedIndex - 1].id);
                  }}
                  onNextArticle={() => {
                    if (selectedIndex < issueArticles.length - 1) {
                      setSelectedArticleId(issueArticles[selectedIndex + 1].id);
                    }
                  }}
                />
              </div>
            </div>
          ) : mobileReaderOpen && selectedArticle ? (
            <div className="h-full w-full">
              <ArticleReader
                article={selectedArticle}
                appearance={appearance}
                isSplitView={false}
                isOnline={isOnline}
                onBackToFeed={() => setMobileReaderOpen(false)}
                onToggleSaveOffline={(art) => onToggleSaveOffline(art)}
                onExtractFullStory={onExtractFullStory}
                onBoostFeed={onBoostFeed}
                onAddToMagazine={onAddToMagazine}
                onShareArticle={onShareArticle}
                onRemoveFromMagazine={
                  isOwner && selectedArticle
                    ? async () => {
                        const match = openedItems.find((i) => (i.articleId || i.id) === selectedArticle.id);
                        if (match) {
                          await onRemoveItemFromMagazine(openedMagazine, match.id);
                          setMobileReaderOpen(false);
                        }
                      }
                    : undefined
                }
                hasPrev={selectedIndex > 0}
                hasNext={selectedIndex >= 0 && selectedIndex < issueArticles.length - 1}
                onPrevArticle={() => {
                  if (selectedIndex > 0) setSelectedArticleId(issueArticles[selectedIndex - 1].id);
                }}
                onNextArticle={() => {
                  if (selectedIndex < issueArticles.length - 1) {
                    setSelectedArticleId(issueArticles[selectedIndex + 1].id);
                  }
                }}
              />
            </div>
          ) : (
            <div className="h-full w-full overflow-y-auto max-w-6xl mx-auto">
              {openedMagazine.description && (
                <p className="px-5 pt-5 text-base text-[var(--text-secondary)] font-editorial italic max-w-3xl">
                  {openedMagazine.description}
                </p>
              )}
              <MagazineFeed
                articles={issueArticles}
                selectedArticleId={effectiveSelectedId}
                onSelectArticle={(art) => {
                  setSelectedArticleId(art.id);
                  setMobileReaderOpen(true);
                }}
                onToggleSaveOffline={onToggleSaveOffline}
                onAddToMagazine={(art, e) => {
                  e.stopPropagation();
                  onAddToMagazine(art);
                }}
                onShareArticle={(art, e) => {
                  e.stopPropagation();
                  onShareArticle(art);
                }}
                density={appearance.feedDensity}
                isSplitView={false}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // Newsstand View: User's Custom Magazines + Public Community Magazines
  return (
    <div className="h-full w-full overflow-y-auto pb-24 md:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-10">
        {/* Section 1: Your Custom Magazines */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-editorial text-2xl font-semibold text-[var(--text-primary)]">
                Your Magazines
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Build your own themed publications from RSS stories and share them anywhere.
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onCreateMagazineClick}
                className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Magazine</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={signInWithGoogle}
                className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Connecting…' : 'Sign in to Create'}</span>
              </button>
            )}
          </div>

          {!user ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-editorial text-lg font-medium text-[var(--text-primary)]">
                  Publish your own curated magazine
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1 max-w-xl">
                  Create a Folio account with Google to organize stories into custom editions, sync your saved reading list, and share links with friends.
                </p>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={signInWithGoogle}
                className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold shrink-0 flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Continue with Google</span>
              </button>
            </div>
          ) : userMagazines.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-[var(--accent)] mx-auto opacity-80" />
              <div>
                <p className="font-editorial text-lg font-medium text-[var(--text-primary)]">
                  No magazines yet
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Start your first custom issue and collect stories from any RSS feed.
                </p>
              </div>
              <button
                type="button"
                onClick={onCreateMagazineClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Magazine</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {userMagazines.map((mag) => (
                <article
                  key={mag.id}
                  onClick={() => onOpenMagazine(mag)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenMagazine(mag);
                    }
                  }}
                  className="group rounded-2xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden">
                    <ArticleImage
                      src={mag.coverImageUrl || undefined}
                      alt={mag.title}
                      category="Design"
                      sourceName={mag.title}
                      className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                      <h3 className="font-editorial text-lg font-semibold leading-snug line-clamp-2">
                        {mag.title}
                      </h3>
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {mag.description || 'Custom curated edition'}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                        {mag.visibility === 'public' ? (
                          <Globe className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>{mag.visibility === 'public' ? 'Public' : 'Private'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mag.articleCount} stories</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onShareMagazine(mag);
                          }}
                          title="Share magazine link"
                          aria-label={`Share ${mag.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditMagazineClick(mag);
                          }}
                          title="Edit magazine"
                          aria-label={`Edit ${mag.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Public Community Magazines */}
        {communityMagazines.length > 0 && (
          <section className="space-y-4">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                Community Editions
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Public magazines shared by Folio readers.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {communityMagazines.map((mag) => (
                <article
                  key={mag.id}
                  onClick={() => onOpenMagazine(mag)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenMagazine(mag);
                    }
                  }}
                  className="group rounded-2xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden">
                    <ArticleImage
                      src={mag.coverImageUrl || undefined}
                      alt={mag.title}
                      category="World"
                      sourceName={mag.title}
                      className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                      <h3 className="font-editorial text-lg font-semibold leading-snug line-clamp-2">
                        {mag.title}
                      </h3>
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {mag.description || 'Public curated magazine'}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                      <span className="truncate">By {mag.ownerName} · {mag.articleCount} stories</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareMagazine(mag);
                        }}
                        aria-label={`Share ${mag.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] shrink-0"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
