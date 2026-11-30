import { Article, BreakingAlert, InterestProfile, NotificationSettings } from '../types/news';
import { INTEREST_TOPICS } from '../data/defaultFeeds';

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export function detectBreakingArticles(
  newArticles: Article[],
  existingIds: Set<string>,
  settings: NotificationSettings,
  interests: InterestProfile
): BreakingAlert[] {
  const alerts: BreakingAlert[] = [];
  const now = Date.now();

  for (const article of newArticles) {
    if (existingIds.has(article.id)) continue;

    // Only treat recently published items (< 12 hours) as breaking candidates
    const ageHours = (now - Date.parse(article.publishedAt)) / (1000 * 60 * 60);
    if (ageHours > 12) continue;

    const text = `${article.title} ${article.excerpt}`.toLowerCase();
    const matchedKeyword = settings.alertKeywords.find(
      (kw) => kw.trim() && text.includes(kw.trim().toLowerCase())
    );

    const allTopics = [...INTEREST_TOPICS, ...(interests.customTopics || [])];
    const matchesInterest =
      allTopics.some(
        (t) =>
          (interests.topicWeights[t.id] ?? 0) >= 2 &&
          t.keywords.some((k) => k.trim() && text.includes(k.trim().toLowerCase()))
      ) ||
      interests.customKeywords.some((k) => k.trim() && text.includes(k.trim().toLowerCase()));

    if (settings.breakingOnly && !matchedKeyword && !matchesInterest) {
      continue;
    }
    if (settings.matchInterestsOnly && !matchesInterest) {
      continue;
    }

    alerts.push({
      id: `alert-${article.id}`,
      articleId: article.id,
      title: article.title,
      source: article.feedTitle,
      reason: matchedKeyword ? `Breaking · ${matchedKeyword}` : 'Priority Interest',
      timestamp: new Date().toISOString(),
    });
  }

  return alerts.slice(0, 3);
}
