export interface ContentBlock {
  type: 'p' | 'h2' | 'h3' | 'blockquote' | 'list' | 'image';
  text?: string;
  items?: string[];
  src?: string;
  alt?: string;
}

export type FeedCategory = string;

export interface CustomTopic {
  id: string;
  label: string;
  keywords: string[];
}

export interface RssFeed {
  id: string;
  title: string;
  url: string;
  siteUrl: string;
  description: string;
  category: FeedCategory;
  kind?: 'news' | 'video';
  enabled: boolean;
  priority: number; // 1 = normal, 2 = priority
  lastFetchedAt?: string;
  lastError?: string;
}

export interface Article {
  id: string;
  feedId: string;
  feedTitle: string;
  feedCategory: FeedCategory;
  title: string;
  link: string;
  author?: string;
  publishedAt: string;
  excerpt: string;
  contentBlocks: ContentBlock[];
  plainText: string;
  imageUrl?: string;
  categories: string[];
  readingTimeMinutes: number;
  fullTextExtracted?: boolean;
  savedOffline?: boolean;
  savedAt?: string;
  isRead?: boolean;
  liked?: boolean;
  curatorNote?: string;
  sharedByName?: string;
  videoUrl?: string;
  videoEmbedUrl?: string;
  videoProvider?: 'native' | 'youtube' | 'vimeo' | 'embed';
  videoExternalId?: string;
  isVerticalVideo?: boolean;
  videoProbed?: boolean;
}

export type ThemeSurface = 'light' | 'sepia' | 'dark' | 'amoled' | 'system';
export type AccentPalette = 'rust' | 'lapis' | 'sage' | 'plum';
export type ReaderFontFace = 'editorial' | 'sans';
export type ReaderFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type ReaderLineHeight = 'compact' | 'balanced' | 'relaxed';
export type LayoutMode = 'auto' | 'split' | 'single';
export type FeedDensity = 'magazine' | 'compact' | 'headlines';
export type NavTab = 'for-you' | 'all' | 'videos' | 'magazines' | 'saved' | 'feeds';

export interface AppearanceSettings {
  theme: ThemeSurface;
  accent: AccentPalette;
  fontFace: ReaderFontFace;
  fontSize: ReaderFontSize;
  lineHeight: ReaderLineHeight;
  layoutMode: LayoutMode;
  feedDensity: FeedDensity;
  excludeAiFeatures?: boolean;
  showYoutubeShorts?: boolean;
}

export interface InterestProfile {
  topicWeights: Record<string, number>; // 0 = off, 1 = follow, 2 = priority
  customTopics?: CustomTopic[];
  customKeywords: string[];
  mutedKeywords: string[];
  feedBoosts: Record<string, number>;
}

export interface NotificationSettings {
  enabled: boolean;
  breakingOnly: boolean;
  matchInterestsOnly: boolean;
  pollIntervalMinutes: number;
  alertKeywords: string[];
}

export interface BreakingAlert {
  id: string;
  articleId: string;
  title: string;
  source: string;
  reason: string;
  timestamp: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  bio: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomMagazine {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  coverImageUrl: string;
  accent: AccentPalette;
  visibility: 'public' | 'private';
  articleCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MagazineItem {
  id: string;
  magazineId: string;
  ownerId: string;
  visibility: 'public' | 'private';
  articleId: string;
  feedId: string;
  feedTitle: string;
  feedCategory: string;
  title: string;
  link: string;
  author: string;
  publishedAt: string;
  excerpt: string;
  imageUrl: string;
  readingTimeMinutes: number;
  plainText: string;
  curatorNote: string;
  addedAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedStory {
  id: string;
  ownerId: string;
  sharedByName: string;
  articleId: string;
  feedId: string;
  feedTitle: string;
  feedCategory: string;
  title: string;
  link: string;
  author: string;
  publishedAt: string;
  excerpt: string;
  imageUrl: string;
  readingTimeMinutes: number;
  plainText: string;
  shareNote: string;
  createdAt?: unknown;
}
