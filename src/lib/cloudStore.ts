import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccentPalette,
  Article,
  ContentBlock,
  CustomMagazine,
  MagazineItem,
  SharedStory,
  UserProfile,
} from '../types/news';
import { OperationType, db, handleFirestoreError } from './firebase';

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  displayNameMax: 120,
  emailMax: 254,
  bioMax: 300,
  magTitleMax: 120,
  magDescMax: 600,
  urlMax: 2000,
  articleIdMax: 256,
  feedTitleMax: 160,
  feedCategoryMax: 80,
  articleTitleMax: 500,
  authorMax: 200,
  publishedAtMax: 64,
  excerptMax: 1500,
  plainTextMax: 25000,
  noteMax: 500,
  maxMagazineItems: 200,
} as const;

function clampStr(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const clean = (value ?? fallback).trim();
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function clampNonEmpty(value: string | undefined | null, maxLen: number, fallback: string): string {
  const s = clampStr(value, maxLen);
  return s.length > 0 ? s : clampStr(fallback, maxLen);
}

function clampInt(value: number | undefined, min: number, max: number, fallback: number): number {
  const num = Number.isFinite(value) ? Math.round(value as number) : fallback;
  return Math.max(min, Math.min(max, num));
}

/** Deterministic ID strictly matching ^[a-zA-Z0-9_-]+$ and <= 128 chars */
export function toSafeDocId(raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `id_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  return `${cleanPrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function buildArticlePlainText(article: Article): string {
  const direct = article.plainText?.trim();
  if (direct && direct.length > 0) return clampStr(direct, BLUEPRINT_LIMITS.plainTextMax);
  const fromBlocks = article.contentBlocks
    .map((b) => (b.text ? b.text : b.items ? b.items.join('\n') : ''))
    .filter(Boolean)
    .join('\n\n');
  if (fromBlocks.trim().length > 0) return clampStr(fromBlocks, BLUEPRINT_LIMITS.plainTextMax);
  return clampStr(article.excerpt, BLUEPRINT_LIMITS.plainTextMax);
}

export function plainTextToBlocks(plainText: string, excerpt?: string): ContentBlock[] {
  const source = (plainText || excerpt || '').trim();
  if (!source) return [];
  return source
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .slice(0, 120)
    .map((text) => ({ type: 'p' as const, text }));
}

export function savedDocToArticle(data: Record<string, unknown>): Article {
  const plainText = String(data.plainText || '');
  const excerpt = String(data.excerpt || '');
  const savedAtMs = timestampToMs(data.savedAt);
  return {
    id: String(data.articleId || ''),
    feedId: String(data.feedId || 'cloud'),
    feedTitle: String(data.feedTitle || 'Saved Story'),
    feedCategory: String(data.feedCategory || 'Technology'),
    title: String(data.title || 'Untitled Story'),
    link: String(data.link || '#'),
    author: data.author ? String(data.author) : undefined,
    publishedAt: String(data.publishedAt || new Date().toISOString()),
    excerpt,
    contentBlocks: plainTextToBlocks(plainText, excerpt),
    plainText,
    imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
    categories: [],
    readingTimeMinutes: Number(data.readingTimeMinutes || 3),
    fullTextExtracted: plainText.length > 400,
    savedOffline: true,
    savedAt: savedAtMs ? new Date(savedAtMs).toISOString() : new Date().toISOString(),
  };
}

export function magazineItemToArticle(item: MagazineItem): Article {
  return {
    id: item.articleId || item.id,
    feedId: item.feedId,
    feedTitle: item.feedTitle,
    feedCategory: item.feedCategory,
    title: item.title,
    link: item.link,
    author: item.author || undefined,
    publishedAt: item.publishedAt,
    excerpt: item.excerpt,
    contentBlocks: plainTextToBlocks(item.plainText, item.excerpt),
    plainText: item.plainText,
    imageUrl: item.imageUrl || undefined,
    categories: [],
    readingTimeMinutes: item.readingTimeMinutes,
    fullTextExtracted: item.plainText.length > 400,
    curatorNote: item.curatorNote || undefined,
  };
}

export function sharedStoryToArticle(story: SharedStory): Article {
  return {
    id: story.articleId || story.id,
    feedId: story.feedId,
    feedTitle: story.feedTitle,
    feedCategory: story.feedCategory,
    title: story.title,
    link: story.link,
    author: story.author || undefined,
    publishedAt: story.publishedAt,
    excerpt: story.excerpt,
    contentBlocks: plainTextToBlocks(story.plainText, story.excerpt),
    plainText: story.plainText,
    imageUrl: story.imageUrl || undefined,
    categories: [],
    readingTimeMinutes: story.readingTimeMinutes,
    fullTextExtracted: story.plainText.length > 400,
    curatorNote: story.shareNote || undefined,
    sharedByName: story.sharedByName,
  };
}

// ---------------- User Profile ----------------

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampNonEmpty(
    user.displayName || user.email?.split('@')[0],
    BLUEPRINT_LIMITS.displayNameMax,
    'Folio Reader'
  );
  const email = clampStr(user.email, BLUEPRINT_LIMITS.emailMax);
  const photoURL = clampStr(user.photoURL, BLUEPRINT_LIMITS.urlMax);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        bio: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return { uid: user.uid, displayName, email, photoURL, bio: '' };
    }
    const existingData = snap.data() as UserProfile;
    const nextDisplayName = clampNonEmpty(existingData.displayName || displayName, BLUEPRINT_LIMITS.displayNameMax, 'Folio Reader');
    await updateDoc(ref, {
      displayName: nextDisplayName,
      email,
      photoURL: photoURL || existingData.photoURL || '',
      bio: clampStr(existingData.bio, BLUEPRINT_LIMITS.bioMax),
      updatedAt: serverTimestamp(),
    });
    return {
      uid: user.uid,
      displayName: nextDisplayName,
      email,
      photoURL: photoURL || existingData.photoURL || '',
      bio: clampStr(existingData.bio, BLUEPRINT_LIMITS.bioMax),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDetails(
  uid: string,
  displayName: string,
  bio: string,
  email: string,
  photoURL: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const cleanName = clampNonEmpty(displayName, BLUEPRINT_LIMITS.displayNameMax, 'Folio Reader');
  const cleanBio = clampStr(bio, BLUEPRINT_LIMITS.bioMax);
  const cleanEmail = clampStr(email, BLUEPRINT_LIMITS.emailMax);
  const cleanPhoto = clampStr(photoURL, BLUEPRINT_LIMITS.urlMax);

  try {
    await updateDoc(ref, {
      displayName: cleanName,
      bio: cleanBio,
      email: cleanEmail,
      photoURL: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
    return { uid, displayName: cleanName, bio: cleanBio, email: cleanEmail, photoURL: cleanPhoto };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- Cloud Saved Articles ----------------

export function subscribeSavedArticles(
  uid: string,
  onData: (articles: Article[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/savedArticles`;
  const q = query(collection(db, 'users', uid, 'savedArticles'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({
          article: savedDocToArticle(d.data()),
          ts: timestampToMs(d.data().savedAt),
        }))
        .sort((a, b) => b.ts - a.ts)
        .map((entry) => entry.article);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function upsertCloudSavedArticle(uid: string, article: Article): Promise<void> {
  const docId = toSafeDocId(article.id);
  const path = `users/${uid}/savedArticles/${docId}`;
  const ref = doc(db, 'users', uid, 'savedArticles', docId);

  const title = clampNonEmpty(article.title, BLUEPRINT_LIMITS.articleTitleMax, 'Untitled Story');
  const author = clampStr(article.author, BLUEPRINT_LIMITS.authorMax);
  const excerpt = clampStr(article.excerpt, BLUEPRINT_LIMITS.excerptMax);
  const imageUrl = clampStr(article.imageUrl, BLUEPRINT_LIMITS.urlMax);
  const readingTimeMinutes = clampInt(article.readingTimeMinutes, 1, 240, 3);
  const plainText = buildArticlePlainText(article);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title,
        author,
        excerpt,
        imageUrl,
        readingTimeMinutes,
        plainText,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        articleId: clampNonEmpty(article.id, BLUEPRINT_LIMITS.articleIdMax, docId),
        feedId: clampNonEmpty(article.feedId, BLUEPRINT_LIMITS.idMax, 'rss'),
        feedTitle: clampNonEmpty(article.feedTitle, BLUEPRINT_LIMITS.feedTitleMax, 'RSS Source'),
        feedCategory: clampNonEmpty(article.feedCategory, BLUEPRINT_LIMITS.feedCategoryMax, 'Technology'),
        title,
        link: clampNonEmpty(article.link, BLUEPRINT_LIMITS.urlMax, 'https://example.com'),
        author,
        publishedAt: clampNonEmpty(article.publishedAt, BLUEPRINT_LIMITS.publishedAtMax, new Date().toISOString()),
        excerpt,
        imageUrl,
        readingTimeMinutes,
        plainText,
        savedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCloudSavedArticle(uid: string, articleId: string): Promise<void> {
  const docId = toSafeDocId(articleId);
  const path = `users/${uid}/savedArticles/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedArticles', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- Custom Magazines ----------------

function mapMagazineDoc(id: string, data: Record<string, unknown>): CustomMagazine {
  return {
    id,
    ownerId: String(data.ownerId || ''),
    ownerName: String(data.ownerName || 'Curator'),
    title: String(data.title || 'Untitled Magazine'),
    description: String(data.description || ''),
    coverImageUrl: String(data.coverImageUrl || ''),
    accent: (['rust', 'lapis', 'sage', 'plum'].includes(String(data.accent))
      ? String(data.accent)
      : 'rust') as AccentPalette,
    visibility: data.visibility === 'private' ? 'private' : 'public',
    articleCount: Number(data.articleCount || 0),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export function subscribeUserMagazines(
  uid: string,
  onData: (magazines: CustomMagazine[]) => void
): () => void {
  const path = 'magazines';
  const q = query(collection(db, 'magazines'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapMagazineDoc(d.id, d.data()))
        .sort((a, b) => timestampToMs(b.updatedAt) - timestampToMs(a.updatedAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePublicMagazines(
  onData: (magazines: CustomMagazine[]) => void
): () => void {
  const path = 'magazines';
  const q = query(collection(db, 'magazines'), where('visibility', '==', 'public'), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapMagazineDoc(d.id, d.data()))
        .sort((a, b) => timestampToMs(b.updatedAt) - timestampToMs(a.updatedAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchMagazineById(magazineId: string): Promise<CustomMagazine | null> {
  const safeId = magazineId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const path = `magazines/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'magazines', safeId));
    if (!snap.exists()) return null;
    return mapMagazineDoc(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createMagazine(input: {
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  coverImageUrl: string;
  accent: AccentPalette;
  visibility: 'public' | 'private';
}): Promise<CustomMagazine> {
  const id = generateSafeId('mag');
  const path = `magazines/${id}`;
  const cleanTitle = clampNonEmpty(input.title, BLUEPRINT_LIMITS.magTitleMax, 'My Magazine');
  const cleanDesc = clampStr(input.description, BLUEPRINT_LIMITS.magDescMax);
  const cleanCover = clampStr(input.coverImageUrl, BLUEPRINT_LIMITS.urlMax);
  const cleanOwnerName = clampNonEmpty(input.ownerName, BLUEPRINT_LIMITS.displayNameMax, 'Folio Curator');

  try {
    await setDoc(doc(db, 'magazines', id), {
      ownerId: input.ownerId,
      ownerName: cleanOwnerName,
      title: cleanTitle,
      description: cleanDesc,
      coverImageUrl: cleanCover,
      accent: input.accent,
      visibility: input.visibility,
      articleCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: input.ownerId,
      ownerName: cleanOwnerName,
      title: cleanTitle,
      description: cleanDesc,
      coverImageUrl: cleanCover,
      accent: input.accent,
      visibility: input.visibility,
      articleCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMagazineDetails(
  magazine: CustomMagazine,
  updates: {
    title: string;
    description: string;
    coverImageUrl: string;
    accent: AccentPalette;
    visibility: 'public' | 'private';
    ownerName: string;
  }
): Promise<void> {
  const path = `magazines/${magazine.id}`;
  const magRef = doc(db, 'magazines', magazine.id);
  const cleanTitle = clampNonEmpty(updates.title, BLUEPRINT_LIMITS.magTitleMax, magazine.title);
  const cleanDesc = clampStr(updates.description, BLUEPRINT_LIMITS.magDescMax);
  const cleanCover = clampStr(updates.coverImageUrl, BLUEPRINT_LIMITS.urlMax);
  const cleanOwnerName = clampNonEmpty(updates.ownerName, BLUEPRINT_LIMITS.displayNameMax, magazine.ownerName);

  try {
    const batch = writeBatch(db);
    batch.update(magRef, {
      title: cleanTitle,
      description: cleanDesc,
      coverImageUrl: cleanCover,
      accent: updates.accent,
      visibility: updates.visibility,
      ownerName: cleanOwnerName,
      updatedAt: serverTimestamp(),
    });

    if (updates.visibility !== magazine.visibility) {
      const itemsSnap = await getDocs(
        query(collection(db, 'magazines', magazine.id, 'items'), where('ownerId', '==', magazine.ownerId))
      );
      itemsSnap.docs.forEach((itemDoc) => {
        batch.update(itemDoc.ref, {
          visibility: updates.visibility,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMagazine(magazine: CustomMagazine): Promise<void> {
  const path = `magazines/${magazine.id}`;
  try {
    const itemsSnap = await getDocs(
      query(collection(db, 'magazines', magazine.id, 'items'), where('ownerId', '==', magazine.ownerId))
    );
    const batch = writeBatch(db);
    itemsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'magazines', magazine.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMagazineItems(
  magazine: CustomMagazine,
  currentUid: string | null,
  onData: (items: MagazineItem[]) => void
): () => void {
  const path = `magazines/${magazine.id}/items`;
  const isOwner = Boolean(currentUid && currentUid === magazine.ownerId);
  const q = isOwner
    ? query(collection(db, 'magazines', magazine.id, 'items'), where('ownerId', '==', currentUid))
    : query(collection(db, 'magazines', magazine.id, 'items'), where('visibility', '==', 'public'));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            magazineId: String(data.magazineId || magazine.id),
            ownerId: String(data.ownerId || ''),
            visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
            articleId: String(data.articleId || ''),
            feedId: String(data.feedId || ''),
            feedTitle: String(data.feedTitle || ''),
            feedCategory: String(data.feedCategory || 'Technology'),
            title: String(data.title || ''),
            link: String(data.link || ''),
            author: String(data.author || ''),
            publishedAt: String(data.publishedAt || ''),
            excerpt: String(data.excerpt || ''),
            imageUrl: String(data.imageUrl || ''),
            readingTimeMinutes: Number(data.readingTimeMinutes || 3),
            plainText: String(data.plainText || ''),
            curatorNote: String(data.curatorNote || ''),
            addedAt: data.addedAt,
            updatedAt: data.updatedAt,
          } satisfies MagazineItem;
        })
        .sort((a, b) => timestampToMs(b.addedAt) - timestampToMs(a.addedAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addArticleToMagazine(
  magazine: CustomMagazine,
  article: Article,
  curatorNote: string
): Promise<'added' | 'updated'> {
  const itemId = toSafeDocId(article.id);
  const itemPath = `magazines/${magazine.id}/items/${itemId}`;
  const itemRef = doc(db, 'magazines', magazine.id, 'items', itemId);
  const magRef = doc(db, 'magazines', magazine.id);
  const cleanNote = clampStr(curatorNote, BLUEPRINT_LIMITS.noteMax);

  try {
    const existingSnap = await getDoc(itemRef);
    if (existingSnap.exists()) {
      await updateDoc(itemRef, {
        curatorNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      return 'updated';
    }

    const magSnap = await getDoc(magRef);
    const currentCount = magSnap.exists() ? Number(magSnap.data().articleCount || 0) : magazine.articleCount;
    const currentVisibility = magSnap.exists() && magSnap.data().visibility === 'private' ? 'private' : 'public';
    const currentCover = magSnap.exists() ? String(magSnap.data().coverImageUrl || '') : magazine.coverImageUrl;

    const batch = writeBatch(db);
    batch.set(itemRef, {
      magazineId: magazine.id,
      ownerId: magazine.ownerId,
      visibility: currentVisibility,
      articleId: clampNonEmpty(article.id, BLUEPRINT_LIMITS.articleIdMax, itemId),
      feedId: clampNonEmpty(article.feedId, BLUEPRINT_LIMITS.idMax, 'rss'),
      feedTitle: clampNonEmpty(article.feedTitle, BLUEPRINT_LIMITS.feedTitleMax, 'RSS Source'),
      feedCategory: clampNonEmpty(article.feedCategory, BLUEPRINT_LIMITS.feedCategoryMax, 'Technology'),
      title: clampNonEmpty(article.title, BLUEPRINT_LIMITS.articleTitleMax, 'Untitled Story'),
      link: clampNonEmpty(article.link, BLUEPRINT_LIMITS.urlMax, 'https://example.com'),
      author: clampStr(article.author, BLUEPRINT_LIMITS.authorMax),
      publishedAt: clampNonEmpty(article.publishedAt, BLUEPRINT_LIMITS.publishedAtMax, new Date().toISOString()),
      excerpt: clampStr(article.excerpt, BLUEPRINT_LIMITS.excerptMax),
      imageUrl: clampStr(article.imageUrl, BLUEPRINT_LIMITS.urlMax),
      readingTimeMinutes: clampInt(article.readingTimeMinutes, 1, 240, 3),
      plainText: buildArticlePlainText(article),
      curatorNote: cleanNote,
      addedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nextCover = currentCover || clampStr(article.imageUrl, BLUEPRINT_LIMITS.urlMax);
    batch.update(magRef, {
      articleCount: Math.min(BLUEPRINT_LIMITS.maxMagazineItems, currentCount + 1),
      coverImageUrl: nextCover,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return 'added';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, itemPath);
  }
}

export async function removeArticleFromMagazine(
  magazine: CustomMagazine,
  itemId: string
): Promise<void> {
  const path = `magazines/${magazine.id}/items/${itemId}`;
  const itemRef = doc(db, 'magazines', magazine.id, 'items', itemId);
  const magRef = doc(db, 'magazines', magazine.id);

  try {
    const magSnap = await getDoc(magRef);
    const currentCount = magSnap.exists() ? Number(magSnap.data().articleCount || 1) : magazine.articleCount;

    const batch = writeBatch(db);
    batch.delete(itemRef);
    batch.update(magRef, {
      articleCount: Math.max(0, currentCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- Shareable Story Links ----------------

export async function createSharedStory(
  ownerId: string,
  sharedByName: string,
  article: Article,
  shareNote: string
): Promise<string> {
  const shareId = generateSafeId('shr');
  const path = `sharedStories/${shareId}`;
  try {
    await setDoc(doc(db, 'sharedStories', shareId), {
      ownerId,
      sharedByName: clampNonEmpty(sharedByName, BLUEPRINT_LIMITS.displayNameMax, 'Folio Reader'),
      articleId: clampNonEmpty(article.id, BLUEPRINT_LIMITS.articleIdMax, shareId),
      feedId: clampNonEmpty(article.feedId, BLUEPRINT_LIMITS.idMax, 'rss'),
      feedTitle: clampNonEmpty(article.feedTitle, BLUEPRINT_LIMITS.feedTitleMax, 'RSS Source'),
      feedCategory: clampNonEmpty(article.feedCategory, BLUEPRINT_LIMITS.feedCategoryMax, 'Technology'),
      title: clampNonEmpty(article.title, BLUEPRINT_LIMITS.articleTitleMax, 'Untitled Story'),
      link: clampNonEmpty(article.link, BLUEPRINT_LIMITS.urlMax, 'https://example.com'),
      author: clampStr(article.author, BLUEPRINT_LIMITS.authorMax),
      publishedAt: clampNonEmpty(article.publishedAt, BLUEPRINT_LIMITS.publishedAtMax, new Date().toISOString()),
      excerpt: clampStr(article.excerpt, BLUEPRINT_LIMITS.excerptMax),
      imageUrl: clampStr(article.imageUrl, BLUEPRINT_LIMITS.urlMax),
      readingTimeMinutes: clampInt(article.readingTimeMinutes, 1, 240, 3),
      plainText: buildArticlePlainText(article),
      shareNote: clampStr(shareNote, BLUEPRINT_LIMITS.noteMax),
      createdAt: serverTimestamp(),
    });
    return shareId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSharedStory(shareId: string): Promise<SharedStory | null> {
  const safeId = shareId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const path = `sharedStories/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedStories', safeId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ownerId: String(data.ownerId || ''),
      sharedByName: String(data.sharedByName || 'Folio Reader'),
      articleId: String(data.articleId || snap.id),
      feedId: String(data.feedId || 'rss'),
      feedTitle: String(data.feedTitle || ''),
      feedCategory: String(data.feedCategory || 'Technology'),
      title: String(data.title || ''),
      link: String(data.link || ''),
      author: String(data.author || ''),
      publishedAt: String(data.publishedAt || ''),
      excerpt: String(data.excerpt || ''),
      imageUrl: String(data.imageUrl || ''),
      readingTimeMinutes: Number(data.readingTimeMinutes || 3),
      plainText: String(data.plainText || ''),
      shareNote: String(data.shareNote || ''),
      createdAt: data.createdAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
