import { INTEREST_TOPICS } from '../data/defaultFeeds';
import { Article, InterestProfile, RssFeed } from '../types/news';

export interface ScoredArticle {
  article: Article;
  score: number;
  reasons: string[];
}

export function rankPersonalizedArticles(
  articles: Article[],
  feeds: RssFeed[],
  profile: InterestProfile
): ScoredArticle[] {
  const feedMap = new Map(feeds.map((f) => [f.id, f]));
  const now = Date.now();

  const results: ScoredArticle[] = [];

  for (const article of articles) {
    const haystack = `${article.title} ${article.excerpt} ${article.categories.join(' ')} ${article.feedCategory}`.toLowerCase();

    // Filter out muted keywords
    const isMuted = profile.mutedKeywords.some(
      (kw) => kw.trim().length > 1 && haystack.includes(kw.trim().toLowerCase())
    );
    if (isMuted) continue;

    let interestScore = 0;
    const reasons: string[] = [];

    // Topic matches (built-in + custom user topics)
    const allTopics = [...INTEREST_TOPICS, ...(profile.customTopics || [])];
    for (const topic of allTopics) {
      const weight = profile.topicWeights[topic.id] ?? 0;
      if (weight <= 0) continue;

      let hits = 0;
      for (const kw of topic.keywords) {
        const normalizedKw = kw.trim().toLowerCase();
        if (normalizedKw && haystack.includes(normalizedKw)) hits++;
      }
      if (hits > 0) {
        interestScore += weight * (14 + Math.min(hits, 3) * 5);
        reasons.push(topic.label);
      }
    }

    // Custom keyword matches
    for (const rawKw of profile.customKeywords) {
      const kw = rawKw.trim().toLowerCase();
      if (kw.length > 1 && haystack.includes(kw)) {
        interestScore += 24;
        reasons.push(`Keyword: ${rawKw.trim()}`);
      }
    }

    // Feed priority & learned affinity
    const feed = feedMap.get(article.feedId);
    if (feed && feed.priority > 1) {
      interestScore += 10;
    }
    const learnedBoost = profile.feedBoosts[article.feedId] ?? 0;
    interestScore += Math.min(20, learnedBoost * 3);

    // Recency decay (fresh stories get a strong boost, decaying smoothly over 48 hours)
    const ageHours = Math.max(0, (now - Date.parse(article.publishedAt)) / (1000 * 60 * 60));
    const recencyScore = Math.max(0, 40 * Math.exp(-ageHours / 28));

    // Read penalty so unread stories bubble up
    const unreadBonus = article.isRead ? -15 : 8;
    const visualBonus = article.imageUrl ? 4 : 0;

    const totalScore = interestScore + recencyScore + unreadBonus + visualBonus;

    results.push({
      article,
      score: totalScore,
      reasons: Array.from(new Set(reasons)).slice(0, 2),
    });
  }

  return results.sort((a, b) => b.score - a.score);
}
