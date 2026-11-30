import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bookmark,
  Check,
  Columns2,
  DownloadCloud,
  Film,
  Flame,
  LayoutGrid,
  Moon,
  Newspaper,
  Pencil,
  Plus,
  RefreshCw,
  Rss,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AddToMagazineModal } from './components/AddToMagazineModal';
import { AlertsModal } from './components/AlertsModal';
import { AppearanceModal } from './components/AppearanceModal';
import { ArticleReader } from './components/ArticleReader';
import { CategorySwipePane } from './components/CategorySwipePane';
import { FeedManagerModal } from './components/FeedManagerModal';
import { InterestsModal } from './components/InterestsModal';
import { MagazineBuilderModal } from './components/MagazineBuilderModal';
import { MagazineFeed } from './components/MagazineFeed';
import { MagazinesView } from './components/MagazinesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ShareModal } from './components/ShareModal';
import { VideoFeed } from './components/VideoFeed';
import { useFirebase } from './contexts/FirebaseContext';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_CATEGORIES,
  DEFAULT_FEEDS,
  DEFAULT_INTERESTS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_VIDEO_FEEDS,
} from './data/defaultFeeds';
import { useFoldableLayout, useOnlineStatus } from './hooks/useAppEnvironment';
import {
  addArticleToMagazine,
  createMagazine,
  deleteMagazine,
  fetchMagazineById,
  fetchSharedStory,
  removeArticleFromMagazine,
  removeCloudSavedArticle,
  sharedStoryToArticle,
  subscribeMagazineItems,
  subscribePublicMagazines,
  subscribeSavedArticles,
  subscribeUserMagazines,
  updateMagazineDetails,
  upsertCloudSavedArticle,
} from './lib/cloudStore';
import { detectBreakingArticles, sendBrowserNotification } from './lib/notifications';
import {
  loadAllArticles,
  loadAppearance,
  loadCategories,
  loadFeeds,
  loadInterests,
  loadNotificationSettings,
  removeFeedArticles,
  saveAppearance,
  saveCategories,
  saveFeeds,
  saveInterests,
  saveNotificationSettings,
  updateArticleRecord,
  upsertArticles,
} from './lib/offlineDb';
import { rankPersonalizedArticles } from './lib/personalization';
import {
  AccentPalette,
  AppearanceSettings,
  Article,
  BreakingAlert,
  CustomMagazine,
  FeedCategory,
  InterestProfile,
  MagazineItem,
  NavTab,
  NotificationSettings,
  RssFeed,
} from './types/news';

export default function App() {
  const isOnline = useOnlineStatus();
  const { user, profile, authReady } = useFirebase();

  const [feeds, setFeeds] = useState<RssFeed[]>([...DEFAULT_FEEDS, ...DEFAULT_VIDEO_FEEDS]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [appearance, setAppearance] = useState<AppearanceSettings>(DEFAULT_APPEARANCE);
  const [interests, setInterests] = useState<InterestProfile>(DEFAULT_INTERESTS);
  const [notifications, setNotifications] = useState<NotificationSettings>(DEFAULT_NOTIFICATIONS);

  const [activeTab, setActiveTab] = useState<NavTab>('for-you');
  const [activeCategory, setActiveCategory] = useState<'All' | FeedCategory>('All');
  const [activeFeedId, setActiveFeedId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingCategoryInline, setIsAddingCategoryInline] = useState(false);
  const [inlineCategoryName, setInlineCategoryName] = useState('');
  const [isEditingCategories, setIsEditingCategories] = useState(false);
  const [editingBarCategory, setEditingBarCategory] = useState<string | null>(null);
  const [editingBarCategoryValue, setEditingBarCategoryValue] = useState('');

  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const [videoReaderArticleId, setVideoReaderArticleId] = useState<string | null>(null);
  const [sharedArticlePreview, setSharedArticlePreview] = useState<Article | null>(null);

  const [isFeedModalOpen, setIsFeedModalOpen] = useState(false);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const [isInterestsOpen, setIsInterestsOpen] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isMagazineBuilderOpen, setIsMagazineBuilderOpen] = useState(false);
  const [editingMagazine, setEditingMagazine] = useState<CustomMagazine | null>(null);
  const [magazineTargetArticle, setMagazineTargetArticle] = useState<Article | null>(null);
  const [shareTarget, setShareTarget] = useState<{ article?: Article | null; magazine?: CustomMagazine | null } | null>(null);

  const [userMagazines, setUserMagazines] = useState<CustomMagazine[]>([]);
  const [publicMagazines, setPublicMagazines] = useState<CustomMagazine[]>([]);
  const [openedMagazine, setOpenedMagazine] = useState<CustomMagazine | null>(null);
  const [openedMagazineItems, setOpenedMagazineItems] = useState<MagazineItem[]>([]);
  const [loadingOpenedMagazine, setLoadingOpenedMagazine] = useState(false);
  const articlesRef = useRef<Article[]>([]);
  articlesRef.current = articles;
  const feedsRef = useRef<RssFeed[]>(feeds);
  feedsRef.current = feeds;
  const appearanceRef = useRef<AppearanceSettings>(appearance);
  appearanceRef.current = appearance;
  const probedVideoIdsRef = useRef<Set<string>>(new Set());
  const isProbingVideosRef = useRef(false);
  const categoryBarRef = useRef<HTMLDivElement>(null);

  const swipeCategories = useMemo(() => ['All', ...categories], [categories]);

  useEffect(() => {
    const bar = categoryBarRef.current;
    if (!bar) return;
    const btn = bar.querySelector<HTMLElement>(
      `[data-category-tab="${CSS.escape(activeCategory)}"]`
    );
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeCategory]);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [activeAlert, setActiveAlert] = useState<BreakingAlert | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { isSplitView, hasHardwareSegments } = useFoldableLayout(appearance.layoutMode);

  // Sync theme classes & CSS accent attribute to <html> across ALL screens
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const effectiveDark =
      appearance.theme === 'dark' ||
      appearance.theme === 'amoled' ||
      (appearance.theme === 'system' && prefersDark);

    root.classList.toggle('dark', effectiveDark);
    root.classList.toggle('amoled', appearance.theme === 'amoled');
    root.classList.toggle('sepia', appearance.theme === 'sepia');
    root.setAttribute('data-accent', appearance.accent);

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        appearance.theme === 'amoled'
          ? '#000000'
          : effectiveDark
            ? '#121316'
            : appearance.theme === 'sepia'
              ? '#F3ECE0'
              : '#F8F7F4'
      );
    }
  }, [appearance.theme, appearance.accent]);

  // Fetch single feed via backend RSS proxy
  const fetchSingleFeed = useCallback(
    async (
      feed: RssFeed,
      includeShortsOverride?: boolean
    ): Promise<{ articles: Article[]; error?: string }> => {
      try {
        const includeShorts =
          includeShortsOverride ?? appearanceRef.current.showYoutubeShorts !== false;
        const res = await fetch('/api/rss/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: feed.url, feedId: feed.id, includeShorts }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { articles: [], error: data.error || 'Feed unreachable' };
        }
        const mapped: Article[] = (data.articles || []).map((item: Article) => ({
          ...item,
          feedCategory: feed.category,
          feedTitle: feed.title || item.feedTitle,
        }));
        return { articles: mapped };
      } catch (err) {
        return {
          articles: [],
          error: err instanceof Error ? err.message : 'Network error',
        };
      }
    },
    []
  );

  const probeArticlesForVideos = useCallback(async (candidates: Article[]) => {
    if (!navigator.onLine || isProbingVideosRef.current || candidates.length === 0) return;

    const unprobed = candidates.filter(
      (a) =>
        !a.videoUrl &&
        !a.videoEmbedUrl &&
        !a.videoProbed &&
        !probedVideoIdsRef.current.has(a.id) &&
        Boolean(a.link && /^https?:\/\//i.test(a.link)) &&
        !/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(a.link)
    );
    if (unprobed.length === 0) return;

    // Pick evenly across feeds (up to 3 newest per feed, max 12 per pass) so active feeds don't starve others
    const sorted = [...unprobed].sort(
      (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
    );
    const perFeedCount = new Map<string, number>();
    const batch: Article[] = [];
    for (const art of sorted) {
      const count = perFeedCount.get(art.feedId) ?? 0;
      if (count >= 3) continue;
      perFeedCount.set(art.feedId, count + 1);
      batch.push(art);
      if (batch.length >= 12) break;
    }
    if (batch.length === 0) return;

    for (const art of batch) {
      probedVideoIdsRef.current.add(art.id);
    }

    isProbingVideosRef.current = true;
    try {
      const res = await fetch('/api/articles/probe-videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articles: batch.map((a) => ({ id: a.id, url: a.link })),
        }),
      });
      if (!res.ok) return;

      const data = (await res.json()) as {
        results?: Array<{
          id: string;
          videoUrl?: string;
          videoEmbedUrl?: string;
          videoProvider?: Article['videoProvider'];
          videoExternalId?: string;
          isVerticalVideo?: boolean;
        }>;
      };
      const resultMap = new Map((data.results || []).map((r) => [r.id, r]));
      const probedIdSet = new Set(batch.map((b) => b.id));

      const applyProbeResult = (art: Article): Article => {
        const hit = resultMap.get(art.id);
        return {
          ...art,
          videoProbed: true,
          videoUrl: hit?.videoUrl || art.videoUrl,
          videoEmbedUrl: hit?.videoEmbedUrl || art.videoEmbedUrl,
          videoProvider: hit?.videoProvider || art.videoProvider,
          videoExternalId: hit?.videoExternalId || art.videoExternalId,
          isVerticalVideo: hit?.isVerticalVideo ?? art.isVerticalVideo,
        };
      };

      setArticles((prev) =>
        prev.map((art) => (probedIdSet.has(art.id) ? applyProbeResult(art) : art))
      );

      const localMatches = articlesRef.current.filter((art) => probedIdSet.has(art.id));
      for (const art of localMatches) {
        await updateArticleRecord(applyProbeResult(art));
      }
    } catch {
      // Silently ignore background probe network errors
    } finally {
      isProbingVideosRef.current = false;
    }
  }, []);

  // Refresh all active feeds
  const refreshAllFeeds = useCallback(
    async (
      currentFeeds: RssFeed[],
      currentArticles: Article[],
      notifSettings: NotificationSettings,
      interestProfile: InterestProfile,
      notifyOnNew: boolean
    ) => {
      if (!navigator.onLine) return;
      const enabledFeeds = currentFeeds.filter((f) => f.enabled);
      if (enabledFeeds.length === 0) return;

      setIsRefreshing(true);
      try {
        const results = await Promise.all(
          enabledFeeds.map(async (feed) => ({
            feed,
            result: await fetchSingleFeed(feed),
          }))
        );

        const incoming: Article[] = [];
        const updatedFeeds = currentFeeds.map((f) => {
          const found = results.find((r) => r.feed.id === f.id);
          if (!found) return f;
          return {
            ...f,
            lastFetchedAt: new Date().toISOString(),
            lastError: found.result.error,
          };
        });

        for (const r of results) {
          incoming.push(...r.result.articles);
        }

        if (incoming.length > 0) {
          const existingIds = new Set(currentArticles.map((a) => a.id));
          const merged = await upsertArticles(incoming);
          setArticles(merged);

          if (notifyOnNew && notifSettings.enabled && existingIds.size > 0) {
            const alerts = detectBreakingArticles(
              incoming,
              existingIds,
              notifSettings,
              interestProfile
            );
            if (alerts.length > 0) {
              const topAlert = alerts[0];
              setActiveAlert(topAlert);
              await sendBrowserNotification(
                `${topAlert.source} · Breaking`,
                topAlert.title,
                topAlert.id
              );
            }
          }

          void probeArticlesForVideos(merged.filter((a) => enabledFeeds.some((f) => f.id === a.feedId)));
        }

        setFeeds(updatedFeeds);
        await saveFeeds(updatedFeeds);
      } finally {
        setIsRefreshing(false);
      }
    },
    [fetchSingleFeed, probeArticlesForVideos]
  );

  // Initial hydration from IndexedDB + live RSS refresh
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedFeeds, storedArticles, storedAppearance, storedInterests, storedNotifs, storedCategories] =
        await Promise.all([
          loadFeeds(),
          loadAllArticles(),
          loadAppearance(),
          loadInterests(),
          loadNotificationSettings(),
          loadCategories(),
        ]);

      if (cancelled) return;
      setFeeds(storedFeeds);
      setArticles(storedArticles);
      setAppearance(storedAppearance);
      setInterests(storedInterests);
      setNotifications(storedNotifs);
      setCategories(storedCategories);
      setHydrated(true);

      if (navigator.onLine) {
        await refreshAllFeeds(storedFeeds, storedArticles, storedNotifs, storedInterests, false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshAllFeeds]);

  // Periodic background polling for breaking updates
  useEffect(() => {
    if (!hydrated || !notifications.enabled) return;
    const ms = Math.max(2, notifications.pollIntervalMinutes) * 60 * 1000;
    const timer = setInterval(() => {
      refreshAllFeeds(feeds, articles, notifications, interests, true);
    }, ms);
    return () => clearInterval(timer);
  }, [hydrated, notifications, feeds, articles, interests, refreshAllFeeds]);

  // Handle share deep links (?magazine=<id> or ?story=<id>)
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const magId = params.get('magazine');
    const storyId = params.get('story');

    if (magId) {
      setActiveTab('magazines');
      setLoadingOpenedMagazine(true);
      fetchMagazineById(magId)
        .then((mag) => {
          if (mag) {
            setOpenedMagazine(mag);
          } else {
            setStatusMessage('This magazine link could not be found or is private.');
            setTimeout(() => setStatusMessage(null), 4000);
          }
        })
        .catch(() => {
          setStatusMessage('This magazine is private or unavailable.');
          setTimeout(() => setStatusMessage(null), 4000);
        })
        .finally(() => setLoadingOpenedMagazine(false));
    } else if (storyId) {
      fetchSharedStory(storyId)
        .then((story) => {
          if (story) {
            const mapped = sharedStoryToArticle(story);
            setSharedArticlePreview(mapped);
            setSelectedArticleId(mapped.id);
            setMobileReaderOpen(true);
          } else {
            setStatusMessage('Shared story link could not be found.');
            setTimeout(() => setStatusMessage(null), 4000);
          }
        })
        .catch(() => {
          setStatusMessage('Unable to open shared story.');
          setTimeout(() => setStatusMessage(null), 4000);
        });
    }
  }, [authReady]);

  // Subscribe to public community magazines
  useEffect(() => {
    if (!authReady) return;
    const unsub = subscribePublicMagazines((mags) => {
      setPublicMagazines(mags);
    });
    return () => unsub();
  }, [authReady]);

  // Subscribe to signed-in user's saved articles & custom magazines
  useEffect(() => {
    if (!authReady || !user) {
      setUserMagazines([]);
      return;
    }

    let initialSynced = false;
    const unsubSaved = subscribeSavedArticles(user.uid, async (cloudSaved) => {
      const localList = articlesRef.current;
      const cloudIds = new Set(cloudSaved.map((a) => a.id));

      // Merge cloud saved articles into local IndexedDB
      if (cloudSaved.length > 0) {
        const merged = await upsertArticles(cloudSaved);
        setArticles(merged);
      }

      // Push any locally saved articles missing from cloud on first connect
      if (!initialSynced) {
        initialSynced = true;
        const localOnlySaved = localList.filter((a) => a.savedOffline && !cloudIds.has(a.id));
        for (const art of localOnlySaved.slice(0, 25)) {
          await upsertCloudSavedArticle(user.uid, art);
        }
      }
    });

    const unsubMags = subscribeUserMagazines(user.uid, (mags) => {
      setUserMagazines(mags);
      setOpenedMagazine((prev) => {
        if (!prev) return null;
        const updated = mags.find((m) => m.id === prev.id);
        return updated || prev;
      });
    });

    return () => {
      unsubSaved();
      unsubMags();
    };
  }, [authReady, user]);

  // Subscribe to items inside the currently opened Magazine
  useEffect(() => {
    if (!openedMagazine) {
      setOpenedMagazineItems([]);
      return;
    }
    setLoadingOpenedMagazine(true);
    const unsub = subscribeMagazineItems(openedMagazine, user?.uid || null, (items) => {
      setOpenedMagazineItems(items);
      setLoadingOpenedMagazine(false);
    });
    return () => unsub();
  }, [openedMagazine, user?.uid]);

  // Compute visible article list based on activeTab, category, feed filter, and search
  const { visibleArticles, matchReasons } = useMemo(() => {
    const enabledNewsFeedIds = new Set(
      feeds.filter((f) => f.enabled && f.kind !== 'video').map((f) => f.id)
    );

    let base = articles.filter((a) => {
      if (activeTab === 'saved') return Boolean(a.savedOffline);
      // Show cached articles if news feed is enabled or if saved offline
      return enabledNewsFeedIds.has(a.feedId) || Boolean(a.savedOffline);
    });

    if (activeCategory !== 'All') {
      base = base.filter((a) => a.feedCategory === activeCategory);
    }

    if (activeFeedId !== 'all') {
      base = base.filter((a) => a.feedId === activeFeedId);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      base = base.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          a.feedTitle.toLowerCase().includes(q)
      );
    }

    if (activeTab === 'for-you') {
      const ranked = rankPersonalizedArticles(base, feeds, interests);
      const reasonsMap: Record<string, string[]> = {};
      for (const r of ranked) {
        if (r.reasons.length > 0) reasonsMap[r.article.id] = r.reasons;
      }
      return {
        visibleArticles: ranked.map((r) => r.article),
        matchReasons: reasonsMap,
      };
    }

    return {
      visibleArticles: base,
      matchReasons: {} as Record<string, string[]>,
    };
  }, [articles, feeds, interests, activeTab, activeCategory, activeFeedId, searchQuery]);

  // Compute playable video items from enabled video channels + any news articles with embedded video
  const videoArticles = useMemo(() => {
    const enabledFeedIds = new Set(feeds.filter((f) => f.enabled).map((f) => f.id));
    const includeYoutubeShorts = appearance.showYoutubeShorts !== false;
    return articles
      .filter((a) => {
        if (!a.videoUrl && !a.videoEmbedUrl) return false;
        if (!enabledFeedIds.has(a.feedId) && !a.savedOffline) return false;
        if (
          !includeYoutubeShorts &&
          a.videoProvider === 'youtube' &&
          (Boolean(a.isVerticalVideo) || /youtube\.com\/shorts\//i.test(a.link))
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
      );
  }, [articles, feeds, appearance.showYoutubeShorts]);

  // When opening the Videos tab, probe any unprobed articles from enabled RSS feeds for page-embedded videos
  useEffect(() => {
    if (activeTab !== 'videos' || !hydrated || !isOnline) return;
    const enabledIds = new Set(feedsRef.current.filter((f) => f.enabled).map((f) => f.id));
    const candidates = articlesRef.current.filter((a) => enabledIds.has(a.feedId));
    void probeArticlesForVideos(candidates);
  }, [activeTab, hydrated, isOnline, probeArticlesForVideos]);

  // Map feedId -> canonical siteUrl for crisp source favicons
  const feedSiteUrls = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of feeds) {
      if (f.siteUrl || f.url) {
        map[f.id] = f.siteUrl || f.url;
      }
    }
    return map;
  }, [feeds]);

  const videoReaderArticle = useMemo(
    () => (videoReaderArticleId ? articles.find((a) => a.id === videoReaderArticleId) || null : null),
    [articles, videoReaderArticleId]
  );

  // Auto-select top story in dual-pane mode if nothing is selected
  useEffect(() => {
    if (isSplitView && visibleArticles.length > 0) {
      const stillVisible = visibleArticles.some((a) => a.id === selectedArticleId);
      const isSharedOpen = Boolean(
        sharedArticlePreview && sharedArticlePreview.id === selectedArticleId
      );
      const hasActiveReaderArticle = Boolean(
        mobileReaderOpen &&
          selectedArticleId &&
          articles.some((a) => a.id === selectedArticleId)
      );
      if (!selectedArticleId || (!stillVisible && !isSharedOpen && !hasActiveReaderArticle)) {
        setSelectedArticleId(visibleArticles[0].id);
      }
    }
  }, [isSplitView, visibleArticles, selectedArticleId, sharedArticlePreview, mobileReaderOpen, articles]);

  const selectedArticle = useMemo(() => {
    if (sharedArticlePreview && sharedArticlePreview.id === selectedArticleId) {
      return sharedArticlePreview;
    }
    return articles.find((a) => a.id === selectedArticleId) || null;
  }, [articles, selectedArticleId, sharedArticlePreview]);

  const selectedIndex = useMemo(
    () => visibleArticles.findIndex((a) => a.id === selectedArticleId),
    [visibleArticles, selectedArticleId]
  );

  const refreshYoutubeSubscriptionsForShorts = useCallback(async () => {
    if (!navigator.onLine) return;
    const ytChannelFeeds = feedsRef.current.filter(
      (f) => f.enabled && /youtube\.com\/feeds\/videos\.xml\?channel_id=/i.test(f.url)
    );
    if (ytChannelFeeds.length === 0) return;
    const results = await Promise.all(
      ytChannelFeeds.map((feed) => fetchSingleFeed(feed, true))
    );
    const incoming = results.flatMap((r) => r.articles);
    if (incoming.length > 0) {
      const merged = await upsertArticles(incoming);
      setArticles(merged);
    }
  }, [fetchSingleFeed]);

  const handleAppearanceChange = (next: AppearanceSettings) => {
    const enablingShorts =
      appearanceRef.current.showYoutubeShorts === false && next.showYoutubeShorts !== false;
    setAppearance(next);
    saveAppearance(next);
    if (enablingShorts) {
      void refreshYoutubeSubscriptionsForShorts();
    }
  };

  const handleToggleYoutubeShorts = () => {
    const nextEnabled = !(appearance.showYoutubeShorts !== false);
    handleAppearanceChange({
      ...appearance,
      showYoutubeShorts: nextEnabled,
    });
  };

  const handleInterestsChange = (next: InterestProfile) => {
    setInterests(next);
    saveInterests(next);
  };

  const handleNotificationsChange = (next: NotificationSettings) => {
    setNotifications(next);
    saveNotificationSettings(next);
  };

  const handleSelectArticle = async (article: Article) => {
    setSharedArticlePreview(null);
    setSelectedArticleId(article.id);
    setMobileReaderOpen(true);
    if (!article.isRead) {
      const updated: Article = { ...article, isRead: true };
      setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
      await updateArticleRecord(updated);
    }
  };

  const handleExtractFullStory = useCallback(async (article: Article): Promise<Article | void> => {
    if (!navigator.onLine) return;
    try {
      const res = await fetch('/api/article/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: article.link }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const hasBlocks = Array.isArray(data.contentBlocks) && data.contentBlocks.length > 0;
      const hasVideo = Boolean(data.videoUrl || data.videoEmbedUrl);
      if (hasBlocks || hasVideo) {
        const updated: Article = {
          ...article,
          contentBlocks: hasBlocks ? data.contentBlocks : article.contentBlocks,
          plainText: data.plainText || article.plainText,
          author: article.author || data.author,
          imageUrl: article.imageUrl || data.imageUrl,
          readingTimeMinutes: data.readingTimeMinutes || article.readingTimeMinutes,
          fullTextExtracted: hasBlocks ? true : article.fullTextExtracted,
          videoUrl: data.videoUrl || article.videoUrl,
          videoEmbedUrl: data.videoEmbedUrl || article.videoEmbedUrl,
          videoProvider: data.videoProvider || article.videoProvider,
          videoExternalId: data.videoExternalId || article.videoExternalId,
          isVerticalVideo: data.isVerticalVideo ?? article.isVerticalVideo,
          videoProbed: true,
        };
        const existsLocally = articlesRef.current.some((a) => a.id === article.id);
        if (existsLocally) {
          setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
          await updateArticleRecord(updated);
        }
        return updated;
      }
    } catch {
      // Keep existing RSS content on failure
    }
  }, []);

  const handleToggleSaveOffline = async (article: Article, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const nextSaved = !article.savedOffline;
    const updated: Article = {
      ...article,
      savedOffline: nextSaved,
      savedAt: nextSaved ? new Date().toISOString() : undefined,
    };
    const existsLocally = articles.some((a) => a.id === article.id);
    if (existsLocally) {
      setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
      await updateArticleRecord(updated);
    } else {
      const merged = await upsertArticles([updated]);
      setArticles(merged);
    }

    if (nextSaved && !article.fullTextExtracted && navigator.onLine) {
      await handleExtractFullStory(updated);
    }

    if (user) {
      if (nextSaved) {
        await upsertCloudSavedArticle(user.uid, updated);
      } else {
        await removeCloudSavedArticle(user.uid, updated.id);
      }
    }
  };

  const handleBoostFeed = async (article: Article) => {
    const nextLiked = !article.liked;
    const updated: Article = { ...article, liked: nextLiked };
    setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
    await updateArticleRecord(updated);

    const currentBoost = interests.feedBoosts[article.feedId] ?? 0;
    const nextInterests: InterestProfile = {
      ...interests,
      feedBoosts: {
        ...interests.feedBoosts,
        [article.feedId]: Math.max(0, currentBoost + (nextLiked ? 1 : -1)),
      },
    };
    handleInterestsChange(nextInterests);
  };

  // Batch cache top stories for offline reading
  const handleCacheStoriesOffline = async () => {
    if (!isOnline || isCachingOffline) return;
    setIsCachingOffline(true);
    const candidates = visibleArticles.slice(0, 10);
    let cachedCount = 0;

    try {
      for (const art of candidates) {
        let target = art;
        if (!target.savedOffline) {
          target = { ...target, savedOffline: true, savedAt: new Date().toISOString() };
          setArticles((prev) => prev.map((a) => (a.id === art.id ? target : a)));
          await updateArticleRecord(target);
        }
        if (!target.fullTextExtracted) {
          await handleExtractFullStory(target);
        }
        cachedCount++;
      }
      setStatusMessage(`Cached ${cachedCount} stories with full text for offline reading.`);
      setTimeout(() => setStatusMessage(null), 3500);
    } finally {
      setIsCachingOffline(false);
    }
  };

  // Feed Management Handlers
  const handleAddFeed = async (feedData: Omit<RssFeed, 'id'>) => {
    const id = `feed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newFeed: RssFeed = { ...feedData, id };
    const nextFeeds = [newFeed, ...feeds];
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);

    if (navigator.onLine) {
      const res = await fetchSingleFeed(newFeed);
      if (res.articles.length > 0) {
        const merged = await upsertArticles(res.articles);
        setArticles(merged);
        void probeArticlesForVideos(res.articles.slice(0, 8));
      }
    }
  };

  const handleImportFeeds = async (imported: Array<Omit<RssFeed, 'id'>>) => {
    const created: RssFeed[] = imported.map((item, idx) => ({
      ...item,
      id: `feed-opml-${Date.now()}-${idx}`,
    }));
    const nextFeeds = [...created, ...feeds];
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);
    await refreshAllFeeds(nextFeeds, articles, notifications, interests, false);
  };

  const handleToggleFeed = async (feedId: string) => {
    const nextFeeds = feeds.map((f) => (f.id === feedId ? { ...f, enabled: !f.enabled } : f));
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);
  };

  const handleTogglePriority = async (feedId: string) => {
    const nextFeeds = feeds.map((f) =>
      f.id === feedId ? { ...f, priority: f.priority > 1 ? 1 : 2 } : f
    );
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);
  };

  const handleRemoveFeed = async (feedId: string) => {
    const nextFeeds = feeds.filter((f) => f.id !== feedId);
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);
    await removeFeedArticles(feedId);
    setArticles((prev) => prev.filter((a) => a.feedId !== feedId || a.savedOffline));
    if (activeFeedId === feedId) setActiveFeedId('all');
  };

  const handleRefreshOneFeed = async (feed: RssFeed) => {
    const res = await fetchSingleFeed(feed);
    if (res.articles.length > 0) {
      const merged = await upsertArticles(res.articles);
      setArticles(merged);
      void probeArticlesForVideos(res.articles.slice(0, 8));
    }
    const nextFeeds = feeds.map((f) =>
      f.id === feed.id
        ? { ...f, lastFetchedAt: new Date().toISOString(), lastError: res.error }
        : f
    );
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);
  };

  const handleAddCategory = async (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    if (categories.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    const next = [...categories, name];
    setCategories(next);
    await saveCategories(next);
  };

  const handleRenameCategory = async (oldName: string, rawNewName: string) => {
    const newName = rawNewName.trim();
    if (!newName || newName === oldName) return;
    if (
      categories.some(
        (c) => c !== oldName && c.toLowerCase() === newName.toLowerCase()
      )
    ) {
      return;
    }

    const next = categories.map((c) => (c === oldName ? newName : c));
    setCategories(next);
    await saveCategories(next);

    const nextFeeds = feeds.map((f) =>
      f.category === oldName ? { ...f, category: newName } : f
    );
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);

    const affected = articles.filter((a) => a.feedCategory === oldName);
    if (affected.length > 0) {
      const updatedArticles = articles.map((a) =>
        a.feedCategory === oldName ? { ...a, feedCategory: newName } : a
      );
      setArticles(updatedArticles);
      for (const art of affected) {
        await updateArticleRecord({ ...art, feedCategory: newName });
      }
    }
    if (activeCategory === oldName) setActiveCategory(newName);
  };

  const handleRemoveCategory = async (name: string) => {
    const next = categories.filter((c) => c !== name);
    setCategories(next);
    await saveCategories(next);

    const fallback = next[0] || 'General';

    // Reassign feeds using deleted category to the first remaining category
    const nextFeeds = feeds.map((f) =>
      f.category === name ? { ...f, category: fallback } : f
    );
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);

    const affected = articles.filter((a) => a.feedCategory === name);
    if (affected.length > 0) {
      const updatedArticles = articles.map((a) =>
        a.feedCategory === name ? { ...a, feedCategory: fallback } : a
      );
      setArticles(updatedArticles);
      for (const art of affected) {
        await updateArticleRecord({ ...art, feedCategory: fallback });
      }
    }
    if (activeCategory === name) setActiveCategory('All');
    if (editingBarCategory === name) {
      setEditingBarCategory(null);
      setEditingBarCategoryValue('');
    }
  };

  const handleRestoreDefaultCategories = async () => {
    const missing = DEFAULT_CATEGORIES.filter(
      (def) => !categories.some((c) => c.toLowerCase() === def.toLowerCase())
    );
    if (missing.length === 0) return;
    const next = [...categories, ...missing];
    setCategories(next);
    await saveCategories(next);
  };

  const handleChangeFeedCategory = async (feedId: string, category: string) => {
    const nextFeeds = feeds.map((f) => (f.id === feedId ? { ...f, category } : f));
    setFeeds(nextFeeds);
    await saveFeeds(nextFeeds);

    const affected = articles.filter((a) => a.feedId === feedId);
    if (affected.length > 0) {
      const updatedArticles = articles.map((a) =>
        a.feedId === feedId ? { ...a, feedCategory: category } : a
      );
      setArticles(updatedArticles);
      for (const art of affected) {
        await updateArticleRecord({ ...art, feedCategory: category });
      }
    }
  };

  const handleSendTestAlert = async () => {
    const target = visibleArticles[0] || articles[0];
    if (!target) return;
    const alert: BreakingAlert = {
      id: `test-${Date.now()}`,
      articleId: target.id,
      title: target.title,
      source: target.feedTitle,
      reason: 'Breaking Update',
      timestamp: new Date().toISOString(),
    };
    setActiveAlert(alert);
    await sendBrowserNotification(`${target.feedTitle} · Breaking`, target.title, alert.id);
  };

  const quickToggleDark = () => {
    const isCurrentlyDark = appearance.theme === 'dark' || appearance.theme === 'amoled';
    handleAppearanceChange({
      ...appearance,
      theme: isCurrentlyDark ? 'light' : 'dark',
    });
  };

  const cycleLayoutMode = () => {
    const order: AppearanceSettings['layoutMode'][] = ['auto', 'split', 'single'];
    const idx = order.indexOf(appearance.layoutMode);
    handleAppearanceChange({
      ...appearance,
      layoutMode: order[(idx + 1) % order.length],
    });
  };

  const cycleDensity = () => {
    const order: AppearanceSettings['feedDensity'][] = ['magazine', 'compact', 'headlines'];
    const idx = order.indexOf(appearance.feedDensity);
    handleAppearanceChange({
      ...appearance,
      feedDensity: order[(idx + 1) % order.length],
    });
  };

  const savedCount = useMemo(
    () => articles.filter((a) => a.savedOffline).length,
    [articles]
  );

  const savedArticleIds = useMemo(
    () => new Set(articles.filter((a) => a.savedOffline).map((a) => a.id)),
    [articles]
  );

  const handleSaveMagazineBuilder = async (data: {
    title: string;
    description: string;
    coverImageUrl: string;
    accent: AccentPalette;
    visibility: 'public' | 'private';
  }) => {
    if (!user) return;
    const ownerName = profile?.displayName || user.displayName || 'Folio Curator';
    if (editingMagazine) {
      await updateMagazineDetails(editingMagazine, {
        ...data,
        ownerName,
      });
      setOpenedMagazine((prev) =>
        prev && prev.id === editingMagazine.id ? { ...prev, ...data, ownerName } : prev
      );
      setStatusMessage(`Updated "${data.title}".`);
    } else {
      const created = await createMagazine({
        ownerId: user.uid,
        ownerName,
        ...data,
      });
      setOpenedMagazine(created);
      setActiveTab('magazines');
      setStatusMessage(`Created magazine "${created.title}".`);
    }
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleQuickCreateMagazine = async (title: string, visibility: 'public' | 'private') => {
    if (!user) throw new Error('Sign in required');
    const ownerName = profile?.displayName || user.displayName || 'Folio Curator';
    return createMagazine({
      ownerId: user.uid,
      ownerName,
      title,
      description: '',
      coverImageUrl: '',
      accent: appearance.accent,
      visibility,
    });
  };

  const handleDeleteMagazine = async (mag: CustomMagazine) => {
    await deleteMagazine(mag);
    if (openedMagazine?.id === mag.id) {
      setOpenedMagazine(null);
    }
    setStatusMessage(`Deleted "${mag.title}".`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const isDarkSurface = appearance.theme === 'dark' || appearance.theme === 'amoled';

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      {/* Desktop Top Bar (Strict 3-Zone Contract: Brand — Nav Links — Actions) */}
      <header className="hidden md:flex items-center justify-between gap-8 px-6 h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('for-you');
            setOpenedMagazine(null);
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className="font-brand-hand text-[32px] leading-none font-bold tracking-normal text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          Folio
        </a>

        {/* Zone 2: Single-line navigation links */}
        <nav className="flex items-center gap-5 lg:gap-7 text-sm font-medium" aria-label="Primary sections">
          {(
            [
              { id: 'for-you', label: 'For You' },
              { id: 'all', label: 'All Stories' },
              { id: 'videos', label: 'Videos' },
              { id: 'magazines', label: 'Magazines' },
              { id: 'saved', label: `Offline (${savedCount})` },
            ] as Array<{ id: NavTab; label: string }>
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'magazines') setOpenedMagazine(null);
                  setMobileReaderOpen(false);
                  setVideoReaderArticleId(null);
                }}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[var(--accent)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsFeedModalOpen(true)}
            className="py-4 border-b-2 border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Manage Feeds
          </button>
        </nav>

        {/* Zone 3: Account + Primary CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsAccountOpen(true)}
            className="h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {user && (profile?.photoURL || user.photoURL) ? (
              <img
                src={profile?.photoURL || user.photoURL || ''}
                alt={profile?.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover"
              />
            ) : (
              <UserIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
            )}
            <span className="max-w-[110px] truncate">
              {user ? profile?.displayName || user.displayName || 'Account' : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsFeedModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Feed</span>
          </button>
        </div>
      </header>

      {/* Mobile Compact Header (<= 52px) */}
      <header className="md:hidden flex items-center justify-between px-4 h-[52px] border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0">
        <span className="font-brand-hand text-[28px] leading-none font-bold tracking-normal text-[var(--text-primary)] whitespace-nowrap">
          Folio
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsAccountOpen(true)}
            aria-label="Account"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            {user && (profile?.photoURL || user.photoURL) ? (
              <img
                src={profile?.photoURL || user.photoURL || ''}
                alt="Account"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover"
              />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={quickToggleDark}
            aria-label="Toggle dark mode"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            {isDarkSurface ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setIsFeedModalOpen(true)}
            className="min-h-[38px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Feed</span>
          </button>
        </div>
      </header>

      {/* Workspace Filter & Utility Toolbar (Below Top Bar) */}
      {activeTab !== 'magazines' && activeTab !== 'videos' && (!mobileReaderOpen || isSplitView) && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          {/* Categories & Feed Filter */}
          <div
            ref={categoryBarRef}
            className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              data-category-tab="All"
              onClick={() => setActiveCategory('All')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === 'All'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              All
            </button>

            {categories.map((cat) => {
              const active = activeCategory === cat;
              if (isEditingCategories && editingBarCategory === cat) {
                return (
                  <form
                    key={cat}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = editingBarCategoryValue.trim();
                      if (trimmed && trimmed !== cat) {
                        handleRenameCategory(cat, trimmed);
                      }
                      setEditingBarCategory(null);
                      setEditingBarCategoryValue('');
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent)] shrink-0"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={editingBarCategoryValue}
                      onChange={(e) => setEditingBarCategoryValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingBarCategory(null);
                          setEditingBarCategoryValue('');
                        }
                      }}
                      aria-label={`Rename ${cat}`}
                      className="w-24 bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label={`Save ${cat}`}
                      className="text-[var(--accent)] hover:opacity-80 p-0.5"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBarCategory(null);
                        setEditingBarCategoryValue('');
                      }}
                      aria-label="Cancel rename"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </form>
                );
              }

              if (isEditingCategories) {
                return (
                  <div
                    key={cat}
                    className="flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBarCategory(cat);
                        setEditingBarCategoryValue(cat);
                      }}
                      title={`Click to rename ${cat}`}
                      className="hover:underline"
                    >
                      {cat}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBarCategory(cat);
                        setEditingBarCategoryValue(cat);
                      }}
                      aria-label={`Rename ${cat}`}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(cat)}
                      aria-label={`Remove ${cat}`}
                      title={`Remove ${cat}`}
                      className="text-[var(--text-muted)] hover:text-red-500 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={cat}
                  type="button"
                  data-category-tab={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}

            {isAddingCategoryInline ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = inlineCategoryName.trim();
                  if (name) {
                    handleAddCategory(name);
                    setActiveCategory(name);
                  }
                  setInlineCategoryName('');
                  setIsAddingCategoryInline(false);
                }}
                className="flex items-center gap-1 shrink-0"
              >
                <input
                  type="text"
                  autoFocus
                  value={inlineCategoryName}
                  onChange={(e) => setInlineCategoryName(e.target.value)}
                  placeholder="Category name..."
                  className="h-8 w-32 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-8 px-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium whitespace-nowrap"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInlineCategoryName('');
                    setIsAddingCategoryInline(false);
                  }}
                  aria-label="Cancel new category"
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingCategories(false);
                    setEditingBarCategory(null);
                    setIsAddingCategoryInline(true);
                  }}
                  title="Create custom category"
                  className="px-2.5 py-1.5 rounded-lg border border-dashed border-[var(--border-strong)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Category</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingCategories((prev) => !prev);
                    setEditingBarCategory(null);
                    setEditingBarCategoryValue('');
                  }}
                  title={isEditingCategories ? 'Finish editing categories' : 'Edit or remove categories'}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isEditingCategories
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {isEditingCategories ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Done</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </>
                  )}
                </button>
              </>
            )}

            <select
              value={activeFeedId}
              onChange={(e) => setActiveFeedId(e.target.value)}
              aria-label="Filter by RSS publication"
              className="ml-1 h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            >
              <option value="all">All Publications</option>
              {feeds
                .filter((f) => f.enabled && f.kind !== 'video')
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
            </select>
          </div>

          {/* Search & Reader Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stories..."
                className="h-8 w-36 sm:w-44 pl-8 pr-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <button
              type="button"
              onClick={() => refreshAllFeeds(feeds, articles, notifications, interests, true)}
              disabled={isRefreshing || !isOnline}
              title="Refresh all RSS feeds"
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleCacheStoriesOffline}
              disabled={isCachingOffline || !isOnline || visibleArticles.length === 0}
              title="Download top 10 stories with full text for offline reading"
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">
                {isCachingOffline ? 'Caching…' : 'Cache Offline'}
              </span>
            </button>

            <button
              type="button"
              onClick={cycleDensity}
              title={`Feed view: ${appearance.feedDensity} (click to cycle)`}
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden xl:inline capitalize">{appearance.feedDensity}</span>
            </button>

            <button
              type="button"
              onClick={cycleLayoutMode}
              title={`Pane layout: ${appearance.layoutMode} (click to switch foldable split/single)`}
              className="hidden sm:flex min-h-[34px] px-2.5 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline capitalize">
                {appearance.layoutMode === 'auto'
                  ? 'Foldable Auto'
                  : appearance.layoutMode === 'split'
                    ? 'Dual-Pane'
                    : 'Single'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsInterestsOpen(true)}
              title="Customize personalized interests"
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="hidden lg:inline">Interests</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAlertsOpen(true)}
              title="Breaking news push notifications"
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Bell className={`w-3.5 h-3.5 ${notifications.enabled ? 'text-[var(--accent)]' : ''}`} />
              <span className="hidden lg:inline">Alerts</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAppearanceOpen(true)}
              title="Customize theme, layout, typography, and AI options"
              className="min-h-[34px] px-2.5 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Options</span>
            </button>

            <PWAInstallButton />
          </div>
        </div>
      )}

      {/* Breaking News Live Toast */}
      {activeAlert && (
        <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl border border-[var(--accent)] bg-[var(--bg-surface)] shadow-md flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                {activeAlert.source} · {activeAlert.reason}
              </p>
              <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                {activeAlert.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = articles.find((a) => a.id === activeAlert.articleId);
                if (target) handleSelectArticle(target);
                setActiveAlert(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
            >
              Read Story
            </button>
            <button
              type="button"
              onClick={() => setActiveAlert(null)}
              aria-label="Dismiss breaking alert"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Offline Sync Status Toast */}
      {statusMessage && (
        <div className="mx-4 sm:mx-6 mt-2.5 px-4 py-2 rounded-xl bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-between shrink-0">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area — Videos, Magazines, Foldable Dual-Pane, or Single-Pane */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {activeTab === 'videos' ? (
          <div className="h-full w-full relative">
            <VideoFeed
              videos={videoArticles}
              isRefreshing={isRefreshing}
              isOnline={isOnline}
              excludeAiFeatures={Boolean(appearance.excludeAiFeatures)}
              showYoutubeShorts={appearance.showYoutubeShorts !== false}
              onToggleYoutubeShorts={handleToggleYoutubeShorts}
              onRefresh={() => refreshAllFeeds(feeds, articles, notifications, interests, true)}
              onOpenFeedManager={() => setIsFeedModalOpen(true)}
              onToggleSaveOffline={handleToggleSaveOffline}
              onBoostFeed={handleBoostFeed}
              onAddToMagazine={(art) => setMagazineTargetArticle(art)}
              onShareArticle={(art) => setShareTarget({ article: art })}
              onOpenStory={(art) => setVideoReaderArticleId(art.id)}
            />
            {videoReaderArticle && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
                <div className="w-full max-w-2xl h-full bg-[var(--bg-surface)] shadow-2xl border-l border-[var(--border-hairline)] overflow-hidden">
                  <ArticleReader
                    article={videoReaderArticle}
                    appearance={appearance}
                    isSplitView={false}
                    isOnline={isOnline}
                    onBackToFeed={() => setVideoReaderArticleId(null)}
                    onToggleSaveOffline={(art) => handleToggleSaveOffline(art)}
                    onExtractFullStory={handleExtractFullStory}
                    onBoostFeed={handleBoostFeed}
                    onAddToMagazine={(art) => setMagazineTargetArticle(art)}
                    onShareArticle={(art) => setShareTarget({ article: art })}
                    hasPrev={false}
                    hasNext={false}
                  />
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'magazines' ? (
          <MagazinesView
            userMagazines={userMagazines}
            publicMagazines={publicMagazines}
            openedMagazine={openedMagazine}
            openedItems={openedMagazineItems}
            loadingOpenedMagazine={loadingOpenedMagazine}
            appearance={appearance}
            isSplitView={isSplitView}
            isOnline={isOnline}
            savedArticleIds={savedArticleIds}
            onOpenMagazine={(mag) => setOpenedMagazine(mag)}
            onCloseOpenedMagazine={() => setOpenedMagazine(null)}
            onCreateMagazineClick={() => {
              setEditingMagazine(null);
              setIsMagazineBuilderOpen(true);
            }}
            onEditMagazineClick={(mag) => {
              setEditingMagazine(mag);
              setIsMagazineBuilderOpen(true);
            }}
            onDeleteMagazine={handleDeleteMagazine}
            onShareMagazine={(mag) => setShareTarget({ magazine: mag })}
            onRemoveItemFromMagazine={async (mag, itemId) => {
              await removeArticleFromMagazine(mag, itemId);
              setStatusMessage('Removed story from magazine.');
              setTimeout(() => setStatusMessage(null), 2500);
            }}
            onToggleSaveOffline={handleToggleSaveOffline}
            onExtractFullStory={handleExtractFullStory}
            onBoostFeed={handleBoostFeed}
            onShareArticle={(art) => setShareTarget({ article: art })}
            onAddToMagazine={(art) => setMagazineTargetArticle(art)}
          />
        ) : isSplitView ? (
          <div className="foldable-shell" data-split="true">
            {/* Left Foldable Pane: Magazine Headlines & Multi-Sized Images */}
            <CategorySwipePane
              categories={swipeCategories}
              activeCategory={activeCategory}
              onSelectCategory={setActiveCategory}
              className="foldable-left-pane w-[42%] lg:w-[44%] border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
            >
              {isRefreshing && articles.length === 0 ? (
                <div className="p-6 space-y-4">
                  <div className="h-52 rounded-2xl bg-[var(--bg-subtle)] animate-pulse" />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="h-44 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                    <div className="h-44 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                  </div>
                </div>
              ) : (
                <MagazineFeed
                  articles={visibleArticles}
                  feedSiteUrls={feedSiteUrls}
                  selectedArticleId={selectedArticleId}
                  onSelectArticle={handleSelectArticle}
                  onToggleSaveOffline={handleToggleSaveOffline}
                  onAddToMagazine={(art, e) => {
                    e.stopPropagation();
                    setMagazineTargetArticle(art);
                  }}
                  onShareArticle={(art, e) => {
                    e.stopPropagation();
                    setShareTarget({ article: art });
                  }}
                  density={appearance.feedDensity}
                  matchReasons={matchReasons}
                  isSplitView={true}
                />
              )}
            </CategorySwipePane>

            {/* Hardware Foldable Hinge Spacer (expands on dual-screen devices) */}
            <div className="foldable-hinge-spacer" aria-hidden="true" />

            {/* Right Foldable Pane: Full Story Reader */}
            <div className="foldable-right-pane flex-1 min-w-0 bg-[var(--bg-surface)]">
              <ArticleReader
                article={selectedArticle}
                appearance={appearance}
                isSplitView={true}
                isOnline={isOnline}
                onToggleSaveOffline={(art) => handleToggleSaveOffline(art)}
                onExtractFullStory={handleExtractFullStory}
                onBoostFeed={handleBoostFeed}
                onAddToMagazine={(art) => setMagazineTargetArticle(art)}
                onShareArticle={(art) => setShareTarget({ article: art })}
                hasPrev={selectedIndex > 0}
                hasNext={selectedIndex >= 0 && selectedIndex < visibleArticles.length - 1}
                onPrevArticle={() => {
                  if (selectedIndex > 0) handleSelectArticle(visibleArticles[selectedIndex - 1]);
                }}
                onNextArticle={() => {
                  if (selectedIndex < visibleArticles.length - 1) {
                    handleSelectArticle(visibleArticles[selectedIndex + 1]);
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
              onBackToFeed={() => {
                setMobileReaderOpen(false);
                setSharedArticlePreview(null);
              }}
              onToggleSaveOffline={(art) => handleToggleSaveOffline(art)}
              onExtractFullStory={handleExtractFullStory}
              onBoostFeed={handleBoostFeed}
              onAddToMagazine={(art) => setMagazineTargetArticle(art)}
              onShareArticle={(art) => setShareTarget({ article: art })}
              hasPrev={selectedIndex > 0}
              hasNext={selectedIndex >= 0 && selectedIndex < visibleArticles.length - 1}
              onPrevArticle={() => {
                if (selectedIndex > 0) handleSelectArticle(visibleArticles[selectedIndex - 1]);
              }}
              onNextArticle={() => {
                if (selectedIndex < visibleArticles.length - 1) {
                  handleSelectArticle(visibleArticles[selectedIndex + 1]);
                }
              }}
            />
          </div>
        ) : (
          <CategorySwipePane
            categories={swipeCategories}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            className="h-full w-full overflow-y-auto max-w-6xl mx-auto"
          >
            {isRefreshing && articles.length === 0 ? (
              <div className="p-6 space-y-4">
                <div className="h-64 rounded-2xl bg-[var(--bg-subtle)] animate-pulse" />
                <div className="grid grid-cols-2 gap-4">
                  <div className="h-48 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                  <div className="h-48 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                </div>
              </div>
            ) : (
              <MagazineFeed
                articles={visibleArticles}
                feedSiteUrls={feedSiteUrls}
                selectedArticleId={selectedArticleId}
                onSelectArticle={handleSelectArticle}
                onToggleSaveOffline={handleToggleSaveOffline}
                onAddToMagazine={(art, e) => {
                  e.stopPropagation();
                  setMagazineTargetArticle(art);
                }}
                onShareArticle={(art, e) => {
                  e.stopPropagation();
                  setShareTarget({ article: art });
                }}
                density={appearance.feedDensity}
                matchReasons={matchReasons}
                isSplitView={false}
              />
            )}
          </CategorySwipePane>
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (<= 56px, total sticky < 15%) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 grid grid-cols-6 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)]"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('for-you');
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'for-you' && !mobileReaderOpen
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>For You</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'all' && !mobileReaderOpen
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Newspaper className="w-4 h-4" />
          <span>Stories</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('videos');
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'videos'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Videos</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('magazines');
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'magazines' && !mobileReaderOpen
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Magazines</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('saved');
            setMobileReaderOpen(false);
            setVideoReaderArticleId(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'saved' && !mobileReaderOpen
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span>Offline</span>
        </button>

        <button
          type="button"
          onClick={() => setIsFeedModalOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[var(--text-muted)]"
        >
          <Rss className="w-4 h-4" />
          <span>Feeds</span>
        </button>
      </nav>

      <OfflineIndicator savedCount={savedCount} />

      {/* Modals */}
      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        savedCount={savedCount}
        magazinesCount={userMagazines.length}
        onOpenMagazines={() => setActiveTab('magazines')}
      />

      <MagazineBuilderModal
        isOpen={isMagazineBuilderOpen}
        onClose={() => {
          setIsMagazineBuilderOpen(false);
          setEditingMagazine(null);
        }}
        editingMagazine={editingMagazine}
        onSubmit={handleSaveMagazineBuilder}
      />

      <AddToMagazineModal
        isOpen={Boolean(magazineTargetArticle)}
        article={magazineTargetArticle}
        magazines={userMagazines}
        onClose={() => setMagazineTargetArticle(null)}
        onAddArticle={async (mag, art, note) => {
          const result = await addArticleToMagazine(mag, art, note);
          setStatusMessage(
            result === 'added' ? `Added story to "${mag.title}".` : `Updated note in "${mag.title}".`
          );
          setTimeout(() => setStatusMessage(null), 2500);
          return result;
        }}
        onQuickCreateMagazine={handleQuickCreateMagazine}
      />

      <ShareModal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        article={shareTarget?.article}
        magazine={shareTarget?.magazine}
      />

      <FeedManagerModal
        isOpen={isFeedModalOpen}
        onClose={() => setIsFeedModalOpen(false)}
        feeds={feeds}
        categories={categories}
        onAddCategory={handleAddCategory}
        onRenameCategory={handleRenameCategory}
        onRemoveCategory={handleRemoveCategory}
        onRestoreDefaultCategories={handleRestoreDefaultCategories}
        onChangeFeedCategory={handleChangeFeedCategory}
        onAddFeed={handleAddFeed}
        onToggleFeed={handleToggleFeed}
        onTogglePriority={handleTogglePriority}
        onRemoveFeed={handleRemoveFeed}
        onRefreshFeed={handleRefreshOneFeed}
        onImportFeeds={handleImportFeeds}
      />

      <AppearanceModal
        isOpen={isAppearanceOpen}
        onClose={() => setIsAppearanceOpen(false)}
        appearance={appearance}
        onChange={handleAppearanceChange}
        hasHardwareSegments={hasHardwareSegments}
      />

      <InterestsModal
        isOpen={isInterestsOpen}
        onClose={() => setIsInterestsOpen(false)}
        interests={interests}
        onChange={handleInterestsChange}
      />

      <AlertsModal
        isOpen={isAlertsOpen}
        onClose={() => setIsAlertsOpen(false)}
        settings={notifications}
        onChange={handleNotificationsChange}
        onSendTestAlert={handleSendTestAlert}
      />
    </div>
  );
}
