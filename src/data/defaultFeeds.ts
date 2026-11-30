import { InterestProfile, RssFeed, AppearanceSettings, NotificationSettings } from '../types/news';

export const DEFAULT_CATEGORIES: string[] = [
  'Technology',
  'World',
  'Science',
  'Design',
  'Business',
  'Culture',
];

export const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  Technology: '/src/assets/images/editorial_tech_architecture_1795776293111.jpg',
  Science: '/src/assets/images/editorial_science_cosmos_1795776293626.jpg',
  Design: '/src/assets/images/editorial_design_studio_1795776293554.jpg',
  World: '/src/assets/images/editorial_global_city_1795776294563.jpg',
  Business: '/src/assets/images/editorial_global_city_1795776294563.jpg',
  Culture: '/src/assets/images/editorial_design_studio_1795776293554.jpg',
};

export const DEFAULT_FEEDS: RssFeed[] = [
  {
    id: 'feed-verge',
    title: 'The Verge',
    url: 'https://www.theverge.com/rss/index.xml',
    siteUrl: 'https://www.theverge.com',
    description: 'Technology, science, art, and culture reporting.',
    category: 'Technology',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-ars',
    title: 'Ars Technica',
    url: 'https://feeds.arstechnica.com/arstechnica/index',
    siteUrl: 'https://arstechnica.com',
    description: 'Deep-dive technology analysis, science, and policy.',
    category: 'Technology',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-bbc-world',
    title: 'BBC World News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    siteUrl: 'https://www.bbc.com/news/world',
    description: 'International breaking news and global reporting.',
    category: 'World',
    enabled: true,
    priority: 2,
  },
  {
    id: 'feed-nasa',
    title: 'NASA Breaking News',
    url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',
    siteUrl: 'https://www.nasa.gov',
    description: 'Missions, astrophysics, Earth observation, and aerospace.',
    category: 'Science',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-smashing',
    title: 'Smashing Magazine',
    url: 'https://www.smashingmagazine.com/feed/',
    siteUrl: 'https://www.smashingmagazine.com',
    description: 'Web design, interface craft, and frontend engineering.',
    category: 'Design',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-npr',
    title: 'NPR News',
    url: 'https://feeds.npr.org/1001/rss.xml',
    siteUrl: 'https://www.npr.org',
    description: 'National and global journalism, economy, and society.',
    category: 'World',
    enabled: true,
    priority: 1,
  },
];

export const DEFAULT_VIDEO_FEEDS: RssFeed[] = [
  {
    id: 'feed-video-nasa',
    title: 'NASA Video',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCLA_DiR1FfKNvjuUpBHmylQ',
    siteUrl: 'https://www.youtube.com/@NASA',
    description: 'Spaceflight launches, ISS dispatches, and astrophysics explainers.',
    category: 'Science',
    kind: 'video',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-video-verge',
    title: 'The Verge Video',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCddiUEpeqJcYeBxX1IVBKvQ',
    siteUrl: 'https://www.youtube.com/@TheVerge',
    description: 'Hardware hands-ons, tech reporting, and visual essays.',
    category: 'Technology',
    kind: 'video',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-video-vox',
    title: 'Vox Video',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCLXo7UDZvByw2ixzpQCufnA',
    siteUrl: 'https://www.youtube.com/@Vox',
    description: 'Visual journalism, world explainers, and investigative shorts.',
    category: 'World',
    kind: 'video',
    enabled: true,
    priority: 1,
  },
  {
    id: 'feed-video-ted',
    title: 'TED Talks',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCAuUUnT6oDeKwE6v1NGQxug',
    siteUrl: 'https://www.youtube.com/@TED',
    description: 'Short talks on science, culture, design, and global ideas.',
    category: 'Culture',
    kind: 'video',
    enabled: true,
    priority: 1,
  },
];

export const CURATED_CATALOG: Array<Omit<RssFeed, 'id' | 'enabled' | 'priority'>> = [
  {
    title: 'MIT Technology Review',
    url: 'https://www.technologyreview.com/feed/',
    siteUrl: 'https://www.technologyreview.com',
    description: 'Emerging technology, AI breakthroughs, and climate tech.',
    category: 'Technology',
  },
  {
    title: 'Wired',
    url: 'https://www.wired.com/feed/rss',
    siteUrl: 'https://www.wired.com',
    description: 'How technology transforms culture, business, and security.',
    category: 'Technology',
  },
  {
    title: 'Quanta Magazine',
    url: 'https://api.quantamagazine.org/feed/',
    siteUrl: 'https://www.quantamagazine.org',
    description: 'Illuminating mathematics, physics, biology, and CS.',
    category: 'Science',
  },
  {
    title: 'The Guardian World',
    url: 'https://www.theguardian.com/world/rss',
    siteUrl: 'https://www.theguardian.com/world',
    description: 'Global affairs, politics, and investigative reporting.',
    category: 'World',
  },
  {
    title: 'Hacker News',
    url: 'https://hnrss.org/frontpage',
    siteUrl: 'https://news.ycombinator.com',
    description: 'Top links from software engineers and founders.',
    category: 'Technology',
  },
  {
    title: 'Colossal',
    url: 'https://www.thisiscolossal.com/feed/',
    siteUrl: 'https://www.thisiscolossal.com',
    description: 'Visual art, architecture, photography, and design.',
    category: 'Culture',
  },
  {
    title: 'Core77',
    url: 'https://feeds.feedburner.com/core77/blog',
    siteUrl: 'https://www.core77.com',
    description: 'Industrial design, hardware craft, and material innovation.',
    category: 'Design',
  },
  {
    title: 'CNBC Top News',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114',
    siteUrl: 'https://www.cnbc.com',
    description: 'Global markets, finance, and corporate strategy.',
    category: 'Business',
  },
  {
    title: 'Kurzgesagt Video',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsXVk37bltHxD1rDPwtNM8Q',
    siteUrl: 'https://www.youtube.com/@kurzgesagt',
    description: 'Animated science, cosmos, biology, and future explainers.',
    category: 'Science',
    kind: 'video',
  },
];

export const INTEREST_TOPICS = [
  { id: 'Artificial Intelligence', label: 'Artificial Intelligence', keywords: ['ai', 'llm', 'model', 'openai', 'gemini', 'neural', 'machine learning', 'chip', 'gpu'] },
  { id: 'Science & Space', label: 'Science & Space', keywords: ['nasa', 'space', 'quantum', 'physics', 'telescope', 'planet', 'mars', 'biology', 'climate'] },
  { id: 'Design & Craft', label: 'Design & Craft', keywords: ['design', 'typography', 'css', 'ui', 'ux', 'architecture', 'industrial', 'foldable', 'layout'] },
  { id: 'Global Affairs', label: 'Global Affairs', keywords: ['world', 'summit', 'election', 'policy', 'europe', 'asia', 'treaty', 'diplomacy', 'government'] },
  { id: 'Software & Web', label: 'Software & Web', keywords: ['software', 'developer', 'linux', 'open source', 'browser', 'security', 'rust', 'typescript'] },
  { id: 'Climate & Energy', label: 'Climate & Energy', keywords: ['climate', 'solar', 'battery', 'grid', 'carbon', 'energy', 'ev', 'fusion', 'renewable'] },
  { id: 'Markets & Economy', label: 'Markets & Economy', keywords: ['economy', 'market', 'inflation', 'fed', 'trade', 'startup', 'revenue', 'stock'] },
  { id: 'Culture & Media', label: 'Culture & Media', keywords: ['film', 'book', 'museum', 'music', 'art', 'photography', 'journalism'] },
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'light',
  accent: 'rust',
  fontFace: 'sans',
  fontSize: 'md',
  lineHeight: 'balanced',
  layoutMode: 'auto',
  feedDensity: 'magazine',
  excludeAiFeatures: false,
  showYoutubeShorts: true,
};

export const DEFAULT_INTERESTS: InterestProfile = {
  topicWeights: {
    'Artificial Intelligence': 2,
    'Science & Space': 2,
    'Design & Craft': 1,
    'Global Affairs': 1,
    'Software & Web': 1,
    'Climate & Energy': 1,
    'Markets & Economy': 0,
    'Culture & Media': 1,
  },
  customTopics: [],
  customKeywords: ['foldable', 'spaceflight', 'open source'],
  mutedKeywords: [],
  feedBoosts: {},
};

export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  enabled: false,
  breakingOnly: true,
  matchInterestsOnly: false,
  pollIntervalMinutes: 10,
  alertKeywords: ['breaking', 'urgent', 'launches', 'announces', 'exclusive', 'alert'],
};
