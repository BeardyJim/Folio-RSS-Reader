import {
  AppearanceSettings,
  Article,
  InterestProfile,
  NotificationSettings,
  RssFeed,
} from '../types/news';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_CATEGORIES,
  DEFAULT_FEEDS,
  DEFAULT_INTERESTS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_VIDEO_FEEDS,
} from '../data/defaultFeeds';

const DB_NAME = 'folio-rss-db';
const DB_VERSION = 1;
const STORE_ARTICLES = 'articles';
const STORE_META = 'meta';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ARTICLES)) {
        const store = db.createObjectStore(STORE_ARTICLES, { keyPath: 'id' });
        store.createIndex('publishedAt', 'publishedAt');
        store.createIndex('feedId', 'feedId');
        store.createIndex('savedOffline', 'savedOffline');
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getMeta<T>(key: string, fallback: T): Promise<T> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result ? (req.result.value as T) : fallback);
      req.onerror = () => resolve(fallback);
    });
  } catch {
    return fallback;
  }
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback silently if storage quota exceeded
  }
}

export async function loadFeeds(): Promise<RssFeed[]> {
  const stored = await getMeta<RssFeed[] | null>('feeds', null);
  if (stored === null) {
    await setMeta('videoFeedsSeeded', true);
    return [...DEFAULT_FEEDS, ...DEFAULT_VIDEO_FEEDS];
  }
  const seeded = await getMeta<boolean>('videoFeedsSeeded', false);
  if (!seeded) {
    const existingUrls = new Set(stored.map((f) => f.url));
    const additions = DEFAULT_VIDEO_FEEDS.filter((vf) => !existingUrls.has(vf.url));
    const merged = additions.length > 0 ? [...stored, ...additions] : stored;
    await setMeta('feeds', merged);
    await setMeta('videoFeedsSeeded', true);
    return merged;
  }
  return stored;
}

export async function saveFeeds(feeds: RssFeed[]): Promise<void> {
  return setMeta('feeds', feeds);
}

export async function loadAppearance(): Promise<AppearanceSettings> {
  const stored = await getMeta<Partial<AppearanceSettings>>('appearance', DEFAULT_APPEARANCE);
  return { ...DEFAULT_APPEARANCE, ...stored };
}

export async function saveAppearance(settings: AppearanceSettings): Promise<void> {
  return setMeta('appearance', settings);
}

export async function loadInterests(): Promise<InterestProfile> {
  return getMeta<InterestProfile>('interests', DEFAULT_INTERESTS);
}

export async function saveInterests(profile: InterestProfile): Promise<void> {
  return setMeta('interests', profile);
}

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  return getMeta<NotificationSettings>('notifications', DEFAULT_NOTIFICATIONS);
}

export async function saveNotificationSettings(settings: NotificationSettings): Promise<void> {
  return setMeta('notifications', settings);
}

export async function loadCategories(): Promise<string[]> {
  const stored = await getMeta<string[] | null>('categories', null);
  if (stored !== null) {
    return stored;
  }
  const legacyCustom = await getMeta<string[]>('customCategories', []);
  return [
    ...DEFAULT_CATEGORIES,
    ...legacyCustom.filter(
      (c) => !DEFAULT_CATEGORIES.some((d) => d.toLowerCase() === c.toLowerCase())
    ),
  ];
}

export async function saveCategories(categories: string[]): Promise<void> {
  return setMeta('categories', categories);
}

const VIDEO_EXTRACTION_VERSION = 2;

export async function loadAllArticles(): Promise<Article[]> {
  try {
    const db = await openDb();
    let items = await new Promise<Article[]>((resolve) => {
      const tx = db.transaction(STORE_ARTICLES, 'readonly');
      const req = tx.objectStore(STORE_ARTICLES).getAll();
      req.onsuccess = () => resolve((req.result as Article[]) || []);
      req.onerror = () => resolve([]);
    });

    const version = await getMeta<number>('videoExtractionVersion', 1);
    if (version < VIDEO_EXTRACTION_VERSION) {
      const feeds = await loadFeeds();
      const videoFeedIds = new Set(feeds.filter((f) => f.kind === 'video').map((f) => f.id));
      items = items.map((art) => {
        if (videoFeedIds.has(art.feedId)) return art;
        return {
          ...art,
          videoUrl: undefined,
          videoEmbedUrl: undefined,
          videoProvider: undefined,
          videoExternalId: undefined,
          isVerticalVideo: undefined,
          videoProbed: false,
        };
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ARTICLES, 'readwrite');
        const store = tx.objectStore(STORE_ARTICLES);
        store.clear();
        for (const art of items) {
          store.put(art);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      await setMeta('videoExtractionVersion', VIDEO_EXTRACTION_VERSION);
    }

    return items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  } catch {
    return [];
  }
}

export async function upsertArticles(incoming: Article[]): Promise<Article[]> {
  const existing = await loadAllArticles();
  const byId = new Map<string, Article>();
  const byLink = new Map<string, Article>();

  for (const art of existing) {
    byId.set(art.id, art);
    byLink.set(art.link, art);
  }

  for (const art of incoming) {
    const prev = byId.get(art.id) || byLink.get(art.link);
    if (prev) {
      const keepPrevVideo = Boolean(prev.videoProbed);
      byId.set(prev.id, {
        ...art,
        id: prev.id,
        savedOffline: prev.savedOffline,
        savedAt: prev.savedAt,
        isRead: prev.isRead,
        liked: prev.liked,
        videoUrl: art.videoUrl || (keepPrevVideo ? prev.videoUrl : undefined),
        videoEmbedUrl: art.videoEmbedUrl || (keepPrevVideo ? prev.videoEmbedUrl : undefined),
        videoProvider: art.videoProvider || (keepPrevVideo ? prev.videoProvider : undefined),
        videoExternalId: art.videoExternalId || (keepPrevVideo ? prev.videoExternalId : undefined),
        isVerticalVideo: art.isVerticalVideo ?? (keepPrevVideo ? prev.isVerticalVideo : undefined),
        videoProbed: prev.videoProbed || art.videoProbed,
        fullTextExtracted: prev.fullTextExtracted || art.fullTextExtracted,
        contentBlocks:
          prev.fullTextExtracted && prev.contentBlocks.length > art.contentBlocks.length
            ? prev.contentBlocks
            : art.contentBlocks,
        plainText:
          prev.fullTextExtracted && prev.plainText.length > art.plainText.length
            ? prev.plainText
            : art.plainText,
      });
    } else {
      byId.set(art.id, art);
    }
  }

  // Keep all offline-saved articles plus newest 360 articles
  const merged = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );
  const kept: Article[] = [];
  let nonSavedCount = 0;
  for (const item of merged) {
    if (item.savedOffline) {
      kept.push(item);
    } else if (nonSavedCount < 360) {
      kept.push(item);
      nonSavedCount++;
    }
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARTICLES, 'readwrite');
      const store = tx.objectStore(STORE_ARTICLES);
      store.clear();
      for (const art of kept) {
        store.put(art);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB write error
  }

  return kept;
}

export async function updateArticleRecord(article: Article): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARTICLES, 'readwrite');
      tx.objectStore(STORE_ARTICLES).put(article);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function removeFeedArticles(feedId: string): Promise<void> {
  const all = await loadAllArticles();
  const kept = all.filter((a) => a.feedId !== feedId || a.savedOffline);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARTICLES, 'readwrite');
      const store = tx.objectStore(STORE_ARTICLES);
      store.clear();
      for (const art of kept) {
        store.put(art);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
