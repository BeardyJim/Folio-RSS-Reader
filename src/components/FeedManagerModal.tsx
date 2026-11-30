import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Globe,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CURATED_CATALOG, DEFAULT_CATEGORIES } from '../data/defaultFeeds';
import { FeedCategory, RssFeed } from '../types/news';
import { SourceFavicon } from './SourceFavicon';

interface DiscoveredFeed {
  url: string;
  title: string;
  description: string;
  siteUrl: string;
  articleCount: number;
  kind?: 'news' | 'video';
}

interface FeedManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  feeds: RssFeed[];
  categories: string[];
  onAddCategory: (name: string) => void;
  onRenameCategory: (oldName: string, newName: string) => void;
  onRemoveCategory: (name: string) => void;
  onRestoreDefaultCategories: () => void;
  onChangeFeedCategory: (feedId: string, category: string) => void;
  onAddFeed: (feed: Omit<RssFeed, 'id'>) => Promise<void>;
  onToggleFeed: (feedId: string) => void;
  onTogglePriority: (feedId: string) => void;
  onRemoveFeed: (feedId: string) => void;
  onRefreshFeed: (feed: RssFeed) => Promise<void>;
  onImportFeeds: (feeds: Array<Omit<RssFeed, 'id'>>) => Promise<void>;
}

export const FeedManagerModal: React.FC<FeedManagerModalProps> = ({
  isOpen,
  onClose,
  feeds,
  categories,
  onAddCategory,
  onRenameCategory,
  onRemoveCategory,
  onRestoreDefaultCategories,
  onChangeFeedCategory,
  onAddFeed,
  onToggleFeed,
  onTogglePriority,
  onRemoveFeed,
  onRefreshFeed,
  onImportFeeds,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FeedCategory>(categories[0] || 'General');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredFeed[]>([]);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const fallbackCategory = categories[0] || 'General';
  const activeSelectedCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : fallbackCategory;
  const hasMissingDefaults = DEFAULT_CATEGORIES.some(
    (def) => !categories.some((c) => c.toLowerCase() === def.toLowerCase())
  );

  const commitRename = (oldName: string) => {
    const trimmed = editingCategoryValue.trim();
    if (trimmed && trimmed !== oldName) {
      onRenameCategory(oldName, trimmed);
      if (selectedCategory === oldName) {
        setSelectedCategory(trimmed);
      }
    }
    setEditingCategory(null);
    setEditingCategoryValue('');
  };

  const handleDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setIsDiscovering(true);
    setError(null);
    setDiscovered([]);

    try {
      const res = await fetch('/api/rss/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not find an RSS feed at that address.');
      }
      setDiscovered(data.feeds || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect website.');
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleSubscribeDiscovered = async (item: DiscoveredFeed) => {
    await onAddFeed({
      title: item.title,
      url: item.url,
      siteUrl: item.siteUrl,
      description: item.description,
      category: activeSelectedCategory,
      kind: item.kind || 'news',
      enabled: true,
      priority: 1,
    });
    setDiscovered((prev) => prev.filter((f) => f.url !== item.url));
    setUrlInput('');
  };

  const handleRefreshOne = async (feed: RssFeed) => {
    setRefreshingId(feed.id);
    try {
      await onRefreshFeed(feed);
    } finally {
      setRefreshingId(null);
    }
  };

  const handleExportOpml = () => {
    const outlines = feeds
      .map(
        (f) =>
          `    <outline text="${f.title.replace(/"/g, '&quot;')}" title="${f.title.replace(/"/g, '&quot;')}" type="rss" xmlUrl="${f.url.replace(/"/g, '&quot;')}" htmlUrl="${f.siteUrl.replace(/"/g, '&quot;')}" category="${f.category}" />`
      )
      .join('\n');
    const opml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Folio Subscriptions</title></head>\n  <body>\n${outlines}\n  </body>\n</opml>`;
    const blob = new Blob([opml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'folio-feeds.opml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportOpml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const doc = new DOMParser().parseFromString(text, 'text/xml');
      const outlines = Array.from(doc.querySelectorAll('outline[xmlUrl]'));
      const parsed: Array<Omit<RssFeed, 'id'>> = [];
      for (const node of outlines) {
        const xmlUrl = node.getAttribute('xmlUrl');
        if (!xmlUrl) continue;
        const title = node.getAttribute('title') || node.getAttribute('text') || new URL(xmlUrl).hostname;
        const htmlUrl = node.getAttribute('htmlUrl') || new URL(xmlUrl).origin;
        const catAttr = node.getAttribute('category');
        const category: FeedCategory =
          catAttr && categories.includes(catAttr) ? catAttr : fallbackCategory;
        if (!feeds.some((f) => f.url === xmlUrl)) {
          parsed.push({
            title,
            url: xmlUrl,
            siteUrl: htmlUrl,
            description: '',
            category,
            enabled: true,
            priority: 1,
          });
        }
      }
      if (parsed.length > 0) {
        await onImportFeeds(parsed);
      } else {
        setError('No new RSS feeds found in the OPML file.');
      }
    } catch {
      setError('Could not read OPML file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage RSS Feeds"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
              Sources & RSS Feeds
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Enter any website URL to auto-discover its RSS/Atom feed, or browse curated publications.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feed manager"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* Add Website or RSS URL */}
          <section>
            <form onSubmit={handleDiscover} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Globe className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://www.wired.com, YouTube channel, or RSS URL"
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
              <select
                value={activeSelectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Feed category"
                className="h-11 px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {categories.length > 0 ? (
                  categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))
                ) : (
                  <option value="General">General</option>
                )}
              </select>
              <button
                type="submit"
                disabled={isDiscovering || !urlInput.trim()}
                className="h-11 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isDiscovering ? 'Finding Feed…' : 'Find Feed'}
              </button>
            </form>

            {error && (
              <p className="mt-2.5 text-xs text-red-600 dark:text-red-400">{error}</p>
            )}

            {discovered.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Discovered Feeds
                </p>
                {discovered.map((item) => {
                  const alreadyAdded = feeds.some((f) => f.url === item.url);
                  return (
                    <div
                      key={item.url}
                      className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <SourceFavicon
                            siteUrl={item.siteUrl}
                            fallbackUrl={item.url}
                            title={item.title}
                            kind={item.kind}
                            size="sm"
                          />
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {item.title}
                          </p>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] truncate mt-0.5 pl-6">
                          {item.url} · {item.articleCount} stories found
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleSubscribeDiscovered(item)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium hover:opacity-90 disabled:opacity-50 shrink-0"
                      >
                        {alreadyAdded ? 'Subscribed' : 'Subscribe'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Categories Management */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Categories
              </h3>
              {hasMissingDefaults && (
                <button
                  type="button"
                  onClick={onRestoreDefaultCategories}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore defaults</span>
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              Add, rename, or remove categories to customize your main filter bar.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = newCategoryInput.trim();
                if (!name) return;
                onAddCategory(name);
                setSelectedCategory(name);
                setNewCategoryInput('');
              }}
              className="flex gap-2 mb-3"
            >
              <input
                type="text"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                placeholder="New category name (e.g. AI Research, Gaming, Local)"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!newCategoryInput.trim()}
                className="h-10 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {categories.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-1">
                  No categories configured. Add one above or restore the defaults.
                </p>
              ) : (
                categories.map((cat) => {
                  const isEditing = editingCategory === cat;
                  if (isEditing) {
                    return (
                      <form
                        key={cat}
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(cat);
                        }}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--accent)]"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editingCategoryValue}
                          onChange={(e) => setEditingCategoryValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingCategory(null);
                              setEditingCategoryValue('');
                            }
                          }}
                          aria-label={`Rename category ${cat}`}
                          className="w-28 bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label={`Save rename for ${cat}`}
                          className="text-[var(--accent)] hover:opacity-80 p-0.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(null);
                            setEditingCategoryValue('');
                          }}
                          aria-label="Cancel rename"
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    );
                  }
                  return (
                    <div
                      key={cat}
                      className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)]"
                    >
                      <span>{cat}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategory(cat);
                          setEditingCategoryValue(cat);
                        }}
                        title={`Rename ${cat}`}
                        aria-label={`Rename category ${cat}`}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors p-0.5"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveCategory(cat)}
                        title={`Remove ${cat}`}
                        aria-label={`Remove category ${cat}`}
                        className="text-[var(--text-muted)] hover:text-red-500 transition-colors p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Subscribed Feeds */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Your Subscriptions ({feeds.length})
              </h3>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".opml,.xml"
                  onChange={handleImportOpml}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import OPML</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportOpml}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export OPML</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl overflow-hidden bg-[var(--bg-canvas)]">
              {feeds.map((feed) => (
                <div
                  key={feed.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <SourceFavicon
                        siteUrl={feed.siteUrl}
                        fallbackUrl={feed.url}
                        title={feed.title}
                        kind={feed.kind}
                        size="sm"
                        className={feed.enabled ? '' : 'opacity-50 grayscale'}
                      />
                      <span
                        className={`text-sm font-medium truncate ${
                          feed.enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] line-through'
                        }`}
                      >
                        {feed.title}
                      </span>
                      <select
                        value={categories.includes(feed.category) ? feed.category : fallbackCategory}
                        onChange={(e) => onChangeFeedCategory(feed.id, e.target.value)}
                        aria-label={`Category for ${feed.title}`}
                        className="h-6 px-1.5 rounded bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] shrink-0"
                      >
                        {categories.length > 0 ? (
                          categories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))
                        ) : (
                          <option value="General">General</option>
                        )}
                      </select>
                      {feed.kind === 'video' && (
                        <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                          · Video
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5 pl-6">
                      {feed.lastError ? `Error: ${feed.lastError}` : feed.url}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTogglePriority(feed.id)}
                      title={feed.priority > 1 ? 'Priority feed' : 'Mark as priority feed'}
                      aria-label="Toggle priority"
                      className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                        feed.priority > 1
                          ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <Star className="w-4 h-4" fill={feed.priority > 1 ? 'currentColor' : 'none'} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRefreshOne(feed)}
                      title="Refresh this feed"
                      aria-label="Refresh feed"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <RefreshCw className={`w-4 h-4 ${refreshingId === feed.id ? 'animate-spin' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFeed(feed.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors ${
                        feed.enabled
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                          : 'border border-[var(--border-hairline)] text-[var(--text-muted)]'
                      }`}
                    >
                      {feed.enabled ? 'Active' : 'Paused'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveFeed(feed.id)}
                      title="Remove feed"
                      aria-label="Remove feed"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Curated Directory */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
              Curated Publications Directory
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CURATED_CATALOG.map((item) => {
                const isAdded = feeds.some((f) => f.url === item.url);
                return (
                  <div
                    key={item.url}
                    className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <SourceFavicon
                          siteUrl={item.siteUrl}
                          fallbackUrl={item.url}
                          title={item.title}
                          kind={item.kind}
                          size="sm"
                        />
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {item.title}
                        </p>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-2">
                        {item.description}
                      </p>
                      <span className="inline-block text-[11px] text-[var(--text-muted)] mt-1.5">
                        {item.category}
                        {item.kind === 'video' ? ' · Video Channel' : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() =>
                        onAddFeed({
                          ...item,
                          category: categories.includes(item.category)
                            ? item.category
                            : fallbackCategory,
                          enabled: true,
                          priority: 1,
                        })
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 transition-colors ${
                        isAdded
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
