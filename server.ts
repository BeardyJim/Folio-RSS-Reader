import 'dotenv/config';
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';
import { XMLParser } from 'fast-xml-parser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_FETCH_BYTES = 2_500_000;
const FETCH_TIMEOUT_MS = 9500;

export interface ContentBlock {
  type: 'p' | 'h2' | 'h3' | 'blockquote' | 'list' | 'image';
  text?: string;
  items?: string[];
  src?: string;
  alt?: string;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
  processEntities: true,
});

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let candidate = rawUrl.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('Private or local network hostnames are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Private IP addresses are not permitted.');
    }
    return parsed;
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      throw new Error('Could not resolve host.');
    }
    for (const record of records) {
      if (isPrivateIp(record.address)) {
        throw new Error('Resolved host points to a restricted network address.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) {
      throw err;
    }
    throw new Error('Unable to resolve external hostname.');
  }
  return parsed;
}

async function safeFetchText(rawUrl: string): Promise<{ text: string; finalUrl: string; contentType: string }> {
  let currentUrl = (await assertSafeExternalUrl(rawUrl)).toString();

  for (let redirects = 0; redirects < 4; redirects++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FolioReader/1.0 (+https://folio.news; RSS Reader)',
          Accept: 'application/rss+xml, application/atom+xml, application/feed+json, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing location header.');
        }
        const resolvedRedirect = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafeExternalUrl(resolvedRedirect)).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Upstream server returned HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        return { text: text.slice(0, MAX_FETCH_BYTES), finalUrl: currentUrl, contentType };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_FETCH_BYTES) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }
      const decoder = new TextDecoder('utf-8', { fatal: false });
      const text = decoder.decode(Buffer.concat(chunks));
      return { text, finalUrl: currentUrl, contentType };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects while fetching feed.');
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    rsquo: '’',
    lsquo: '‘',
    rdquo: '”',
    ldquo: '“',
    hellip: '…',
    middot: '·',
  };
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => named[name.toLowerCase()] ?? full);
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function toSafeHttpUrl(raw: unknown, baseUrl?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = decodeHtmlEntities(raw).trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return undefined;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return undefined;
    const href = resolved.toString();
    // Skip tiny tracking pixels
    if (/1x1|pixel\.gif|feedburner\.com\/~r\/|doubleclick\.net|scorecardresearch/i.test(href)) {
      return undefined;
    }
    return href;
  } catch {
    return undefined;
  }
}

interface VideoMetadata {
  videoUrl?: string;
  videoEmbedUrl?: string;
  videoProvider?: 'native' | 'youtube' | 'vimeo' | 'embed';
  videoExternalId?: string;
  isVerticalVideo?: boolean;
}

const AD_VIDEO_URL_PATTERN =
  /doubleclick\.net|googlesyndication\.com|googleadservices\.com|amazon-adsystem|connatix\.com|primis\.tech|aniview\.com|vdo\.ai|taboola\.com|outbrain\.com|teads\.tv|imasdk\.googleapis|ex\.co|spotxchange|springserve|pubmatic|rubiconproject|\/ad[sv]?\/|preroll|midroll/i;

function isAdOrTrackerVideoUrl(url: string): boolean {
  return AD_VIDEO_URL_PATTERN.test(url);
}

function normalizeVideoEmbed(rawUrl: string): VideoMetadata {
  const safe = toSafeHttpUrl(decodeHtmlEntities(rawUrl || ''));
  if (!safe || isAdOrTrackerVideoUrl(safe)) return {};

  // Direct HTML5 video files (avoid HLS .m3u8 that won't natively play on Chrome)
  if (/\.(mp4|webm|m4v|mov|ogv)(\?|$)/i.test(safe)) {
    return { videoUrl: safe, videoProvider: 'native' };
  }

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();

    // YouTube variants: watch?v=, youtu.be/, /embed/, /shorts/, /live/, /v/
    if (
      host.includes('youtube.com') ||
      host.includes('youtube-nocookie.com') ||
      host === 'youtu.be'
    ) {
      let ytId = '';
      let isVerticalVideo = false;
      if (host === 'youtu.be') {
        ytId = parsed.pathname.split('/').filter(Boolean)[0] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        ytId = parsed.pathname.split('/')[2] || '';
        isVerticalVideo = true;
      } else if (
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/v/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        ytId = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname === '/watch') {
        ytId = parsed.searchParams.get('v') || '';
      }
      ytId = ytId.replace(/[^a-zA-Z0-9_-]/g, '');
      const reservedYtIds = new Set(['videoseries', 'playlist', 'channel', 'results', 'subscribe']);
      if (ytId.length === 11 && !reservedYtIds.has(ytId.toLowerCase())) {
        return {
          videoEmbedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`,
          videoProvider: 'youtube',
          videoExternalId: ytId,
          isVerticalVideo,
        };
      }
    }

    // Vimeo variants
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,})/);
      if (match?.[1]) {
        return {
          videoEmbedUrl: `https://player.vimeo.com/video/${match[1]}?playsinline=1&dnt=1`,
          videoProvider: 'vimeo',
          videoExternalId: match[1],
        };
      }
    }

    // Dailymotion
    if (host.includes('dailymotion.com') || host === 'dai.ly') {
      const match =
        host === 'dai.ly'
          ? parsed.pathname.match(/\/([a-zA-Z0-9]{5,})/)
          : parsed.pathname.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]{5,})/);
      if (match?.[1]) {
        return {
          videoEmbedUrl: `https://www.dailymotion.com/embed/video/${match[1]}`,
          videoProvider: 'embed',
          videoExternalId: match[1],
        };
      }
    }

    // Streamable
    if (host.includes('streamable.com')) {
      const match = parsed.pathname.match(/^\/(?:e\/|o\/)?([a-zA-Z0-9]{5,12})\/?$/);
      const reservedStreamable = new Set([
        'about',
        'login',
        'signup',
        'pricing',
        'terms',
        'privacy',
        'explore',
        'features',
        'contact',
      ]);
      if (match?.[1] && !reservedStreamable.has(match[1].toLowerCase())) {
        return {
          videoEmbedUrl: `https://streamable.com/e/${match[1]}`,
          videoProvider: 'embed',
          videoExternalId: match[1],
        };
      }
    }

    // PeerTube embed paths
    if (parsed.pathname.includes('/videos/embed/')) {
      return {
        videoEmbedUrl: safe,
        videoProvider: 'embed',
      };
    }
  } catch {
    return {};
  }

  return {};
}

function stripNonStoryHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<template[\s\S]*?<\/template>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(
      /<(section|div)\b[^>]*\b(?:class|id)=["'][^"']*(?:related|recommend|trending|popular|more-videos|up-next|watch-next|playlist|sidebar|newsletter|comments|promo|outbrain|taboola)[^"']*["'][^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>/gi,
      ''
    );
}

function extractEmbeddedPlayerFromCleanHtml(cleanHtml: string, baseUrl?: string): VideoMetadata {
  if (!cleanHtml) return {};

  // 1. Direct <video> / <source> tags (skip decorative silent background/GIF loops & ad videos)
  const videoElemRegex = /<video\b([^>]*)>([\s\S]*?)<\/video>|<video\b([^>]*)\/?>/gi;
  let vm: RegExpExecArray | null;
  while ((vm = videoElemRegex.exec(cleanHtml)) !== null) {
    const attrs = vm[1] || vm[3] || '';
    const inner = vm[2] || '';
    if (/\baria-hidden=["']true["']/i.test(attrs) || /\brole=["']presentation["']/i.test(attrs)) {
      continue;
    }
    const isSilentLoopWithoutControls =
      /\bloop\b/i.test(attrs) && /\bmuted\b/i.test(attrs) && !/\bcontrols\b/i.test(attrs);
    if (isSilentLoopWithoutControls) {
      continue;
    }

    const srcMatch =
      attrs.match(/\b(?:src|data-src)=["']([^"']+)["']/i) ||
      inner.match(/<source\b[^>]*\bsrc=["']([^"']+)["'][^>]*\btype=["']video\//i) ||
      inner.match(/<source\b[^>]*\btype=["']video\/[^"']*["'][^>]*\bsrc=["']([^"']+)["']/i) ||
      inner.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i);
    if (srcMatch?.[1]) {
      const resolved = toSafeHttpUrl(decodeHtmlEntities(srcMatch[1]), baseUrl);
      if (resolved && !/\.m3u8(\?|$)/i.test(resolved) && !isAdOrTrackerVideoUrl(resolved)) {
        return { videoUrl: resolved, videoProvider: 'native' };
      }
    }
  }

  // 2. Embedded <iframe> (including lazy-loaded data-src / data-lazy-src)
  const iframeRegex = /<iframe\b[^>]*\b(?:src|data-src|data-lazy-src)=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = iframeRegex.exec(cleanHtml)) !== null) {
    const resolved = toSafeHttpUrl(decodeHtmlEntities(m[1]), baseUrl);
    if (resolved) {
      const info = normalizeVideoEmbed(resolved);
      if (info.videoEmbedUrl || info.videoUrl) return info;
    }
  }

  // 3. Explicit custom video embed containers (e.g. Ars <div src="https://youtube.com/embed/..."> or <lite-youtube videoid="...">)
  const customEmbedRegex =
    /<(?:div|lite-youtube|amp-youtube)\b[^>]*\b(?:src|data-src|data-embed-url)=["']([^"']+)["'][^>]*>/gi;
  let cm: RegExpExecArray | null;
  while ((cm = customEmbedRegex.exec(cleanHtml)) !== null) {
    const resolved = toSafeHttpUrl(decodeHtmlEntities(cm[1]), baseUrl);
    if (resolved) {
      const info = normalizeVideoEmbed(resolved);
      if (info.videoEmbedUrl || info.videoUrl) return info;
    }
  }

  const liteYtMatch = cleanHtml.match(/<(?:lite-youtube|amp-youtube)\b[^>]*\b(?:videoid|data-videoid)=["']([a-zA-Z0-9_-]{11})["']/i);
  if (liteYtMatch?.[1]) {
    return {
      videoEmbedUrl: `https://www.youtube-nocookie.com/embed/${liteYtMatch[1]}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`,
      videoProvider: 'youtube',
      videoExternalId: liteYtMatch[1],
    };
  }

  return {};
}

function extractVideoFromRssHtml(html: string, baseUrl?: string): VideoMetadata {
  if (!html) return {};
  const cleanHtml = stripNonStoryHtml(html);

  const embedded = extractEmbeddedPlayerFromCleanHtml(cleanHtml, baseUrl);
  if (embedded.videoUrl || embedded.videoEmbedUrl) {
    return embedded;
  }

  // Only match standalone oEmbed-style paragraphs in RSS feeds (e.g. <p>https://youtu.be/abc</p>),
  // never inline <a href="..."> prose links or citations.
  const standaloneUrlRegex =
    /(?:^|<p\b[^>]*>|<div\b[^>]*>|<br\s*\/?>|\n)\s*(https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=[a-zA-Z0-9_-]{11}|shorts\/[a-zA-Z0-9_-]{11}|embed\/[a-zA-Z0-9_-]{11}|live\/[a-zA-Z0-9_-]{11})|youtu\.be\/[a-zA-Z0-9_-]{11}|vimeo\.com\/\d{5,})[^\s"'<>]*)\s*(?=<\/p>|<\/div>|<br\s*\/?>|\n|$)/gi;
  let sm: RegExpExecArray | null;
  while ((sm = standaloneUrlRegex.exec(cleanHtml)) !== null) {
    const resolved = toSafeHttpUrl(decodeHtmlEntities(sm[1]), baseUrl);
    if (resolved) {
      const info = normalizeVideoEmbed(resolved);
      if (info.videoEmbedUrl || info.videoUrl) return info;
    }
  }

  return {};
}

function extractVideoFromArticlePage(html: string, pageUrl: string): VideoMetadata {
  if (!html) return {};

  // 1. Inspect strictly the primary article container (never fall back to full <body> or <script> blobs)
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const rawBodyScope =
    articleMatch?.[1] ||
    mainMatch?.[1] ||
    html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ||
    '';

  if (rawBodyScope) {
    const cleanScope = stripNonStoryHtml(rawBodyScope);
    const fromBody = extractEmbeddedPlayerFromCleanHtml(cleanScope, pageUrl);
    if (fromBody.videoUrl || fromBody.videoEmbedUrl) {
      return fromBody;
    }
  }

  // 2. Fallback to article-level OpenGraph / Twitter video tags inside <head> only
  const headHtml = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
  if (headHtml) {
    const metaVideoRegex =
      /<meta\b[^>]+(?:property|name)=["'](?:og:video:secure_url|og:video:url|og:video|twitter:player:stream)["'][^>]+content=["']([^"']+)["']|<meta\b[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:video:secure_url|og:video:url|og:video|twitter:player:stream)["']/gi;
    let metaMatch: RegExpExecArray | null;
    while ((metaMatch = metaVideoRegex.exec(headHtml)) !== null) {
      const rawCandidate = decodeHtmlEntities(metaMatch[1] || metaMatch[2] || '');
      const resolved = toSafeHttpUrl(rawCandidate, pageUrl);
      if (resolved) {
        const info = normalizeVideoEmbed(resolved);
        if (info.videoEmbedUrl || info.videoUrl) return info;
      }
    }
  }

  return {};
}

function htmlToBlocks(html: string, baseUrl?: string): { blocks: ContentBlock[]; plainText: string; firstImage?: string } {
  if (!html) return { blocks: [], plainText: '' };

  const cleaned = html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '');

  const blocks: ContentBlock[] = [];
  let firstImage: string | undefined;

  // Tokenize block-level elements in document order
  const blockRegex = /<(h1|h2|h3|h4|p|blockquote|ul|ol|figure|img)\b([^>]*)>([\s\S]*?)<\/\1>|<img\b([^>]*?)\/?>/gi;
  let match: RegExpExecArray | null;
  let lastIndex = 0;

  while ((match = blockRegex.exec(cleaned)) !== null) {
    lastIndex = match.index + match[0].length;
    const tag = (match[1] || 'img').toLowerCase();
    const attrs = match[2] || match[4] || '';
    const inner = match[3] || '';

    if (tag === 'img' || tag === 'figure') {
      const imgAttrs = tag === 'img' ? attrs : inner;
      const srcMatch = imgAttrs.match(/\bsrc=["']([^"']+)["']/i) || imgAttrs.match(/\bdata-src=["']([^"']+)["']/i);
      const altMatch = imgAttrs.match(/\balt=["']([^"']*)["']/i);
      const safeSrc = toSafeHttpUrl(srcMatch?.[1], baseUrl);
      if (safeSrc) {
        if (!firstImage) firstImage = safeSrc;
        blocks.push({
          type: 'image',
          src: safeSrc,
          alt: altMatch?.[1] ? decodeHtmlEntities(altMatch[1]).trim() : undefined,
        });
      }
      if (tag === 'figure') {
        const capMatch = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
        const capText = capMatch ? stripTags(capMatch[1]) : '';
        if (capText.length > 6) {
          blocks.push({ type: 'p', text: capText });
        }
      }
      continue;
    }

    // Check for inline image inside <p>
    if (tag === 'p') {
      const inlineImg = inner.match(/<img\b([^>]*?)\/?>/i);
      if (inlineImg) {
        const srcMatch = inlineImg[1].match(/\bsrc=["']([^"']+)["']/i);
        const altMatch = inlineImg[1].match(/\balt=["']([^"']*)["']/i);
        const safeSrc = toSafeHttpUrl(srcMatch?.[1], baseUrl);
        if (safeSrc) {
          if (!firstImage) firstImage = safeSrc;
          blocks.push({
            type: 'image',
            src: safeSrc,
            alt: altMatch?.[1] ? decodeHtmlEntities(altMatch[1]).trim() : undefined,
          });
        }
      }
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: string[] = [];
      const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const text = stripTags(liMatch[1]);
        if (text) items.push(text);
      }
      if (items.length > 0) {
        blocks.push({ type: 'list', items });
      }
      continue;
    }

    const text = stripTags(inner);
    if (!text || text.length < 2) continue;

    if (tag === 'h1' || tag === 'h2') {
      blocks.push({ type: 'h2', text });
    } else if (tag === 'h3' || tag === 'h4') {
      blocks.push({ type: 'h3', text });
    } else if (tag === 'blockquote') {
      blocks.push({ type: 'blockquote', text });
    } else {
      blocks.push({ type: 'p', text });
    }
  }

  // Fallback if feed description was plain text without HTML block tags
  if (blocks.length === 0 || lastIndex === 0) {
    const plain = stripTags(cleaned);
    if (plain) {
      const sentences = plain.split(/\n+/).map((s) => s.trim()).filter(Boolean);
      for (const s of sentences) {
        blocks.push({ type: 'p', text: s });
      }
    }
  }

  const plainText = blocks
    .map((b) => (b.text ? b.text : b.items ? b.items.join(' ') : ''))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { blocks, plainText, firstImage };
}

function asArray(val: unknown): unknown[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function asRecordArray(val: unknown): Record<string, unknown>[] {
  return asArray(val).filter(
    (v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object'
  );
}

function textVal(val: unknown): string {
  if (typeof val === 'string') return decodeHtmlEntities(val).trim();
  if (typeof val === 'number') return String(val);
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj['#text'] === 'string') return decodeHtmlEntities(obj['#text']).trim();
    if (typeof obj['@_href'] === 'string') return obj['@_href'].trim();
  }
  return '';
}

function pickAtomLink(linkNode: unknown, baseUrl: string): string {
  const links = asArray(linkNode);
  for (const l of links) {
    if (typeof l === 'string') {
      const u = toSafeHttpUrl(l, baseUrl);
      if (u) return u;
    } else if (l && typeof l === 'object') {
      const rel = String((l as Record<string, unknown>)['@_rel'] || 'alternate').toLowerCase();
      if (rel === 'alternate' || !rel) {
        const u = toSafeHttpUrl((l as Record<string, unknown>)['@_href'], baseUrl);
        if (u) return u;
      }
    }
  }
  for (const l of links) {
    if (l && typeof l === 'object') {
      const u = toSafeHttpUrl((l as Record<string, unknown>)['@_href'], baseUrl);
      if (u) return u;
    }
  }
  return baseUrl;
}

function pickMediaImage(item: Record<string, unknown>, baseUrl: string): string | undefined {
  const candidates: unknown[] = [];

  for (const t of asRecordArray(item['media:thumbnail'])) {
    candidates.push(t['@_url']);
  }

  const mediaGroup = item['media:group'] as Record<string, unknown> | undefined;
  if (mediaGroup && typeof mediaGroup === 'object') {
    for (const t of asRecordArray(mediaGroup['media:thumbnail'])) {
      candidates.push(t['@_url']);
    }
    for (const m of asRecordArray(mediaGroup['media:content'])) {
      const type = String(m['@_type'] || '').toLowerCase();
      const medium = String(m['@_medium'] || '').toLowerCase();
      const urlStr = String(m['@_url'] || '');
      if (
        type.startsWith('image/') ||
        medium === 'image' ||
        /\.(jpe?g|png|webp|avif)(\?|$)/i.test(urlStr)
      ) {
        candidates.push(urlStr);
      }
    }
  }

  for (const m of asRecordArray(item['media:content'])) {
    const type = String(m['@_type'] || '').toLowerCase();
    const medium = String(m['@_medium'] || '').toLowerCase();
    const urlStr = String(m['@_url'] || '');
    if (
      type.startsWith('image/') ||
      medium === 'image' ||
      (!type && !medium && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(urlStr))
    ) {
      candidates.push(urlStr);
    }
  }

  for (const enc of asRecordArray(item['enclosure'])) {
    const type = String(enc['@_type'] || '').toLowerCase();
    if (type.startsWith('image/') || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(String(enc['@_url'] || ''))) {
      candidates.push(enc['@_url']);
    }
  }

  for (const l of asRecordArray(item['link'])) {
    if (String(l['@_rel'] || '').toLowerCase() === 'enclosure') {
      const type = String(l['@_type'] || '').toLowerCase();
      if (type.startsWith('image/')) candidates.push(l['@_href']);
    }
  }

  if (item['itunes:image'] && typeof item['itunes:image'] === 'object') {
    candidates.push((item['itunes:image'] as Record<string, unknown>)['@_href']);
  }

  for (const c of candidates) {
    const safe = toSafeHttpUrl(c, baseUrl);
    if (safe) return safe;
  }
  return undefined;
}

function pickMediaVideo(
  item: Record<string, unknown>,
  html: string,
  link: string
): VideoMetadata {
  const mediaGroup = item['media:group'] as Record<string, unknown> | undefined;
  const candidateEntries: Array<{ url: string; type: string; medium: string }> = [];

  for (const enc of asRecordArray(item['enclosure'])) {
    candidateEntries.push({
      url: String(enc['@_url'] || ''),
      type: String(enc['@_type'] || '').toLowerCase(),
      medium: '',
    });
  }

  for (const l of asRecordArray(item['link'])) {
    if (String(l['@_rel'] || '').toLowerCase() === 'enclosure') {
      candidateEntries.push({
        url: String(l['@_href'] || ''),
        type: String(l['@_type'] || '').toLowerCase(),
        medium: '',
      });
    }
  }

  const mediaContents = [
    ...asRecordArray(item['media:content']),
    ...(mediaGroup && typeof mediaGroup === 'object' ? asRecordArray(mediaGroup['media:content']) : []),
  ];

  for (const m of mediaContents) {
    candidateEntries.push({
      url: String(m['@_url'] || ''),
      type: String(m['@_type'] || '').toLowerCase(),
      medium: String(m['@_medium'] || '').toLowerCase(),
    });
  }

  const isYoutubeShortLink = /youtube\.com\/shorts\//i.test(link);

  for (const entry of candidateEntries) {
    if (!entry.url) continue;
    const normalized = normalizeVideoEmbed(entry.url);
    if (normalized.videoUrl || normalized.videoEmbedUrl) {
      if (normalized.videoProvider === 'youtube' && isYoutubeShortLink) {
        return { ...normalized, isVerticalVideo: true };
      }
      return normalized;
    }
    const isImage =
      entry.type.startsWith('image/') ||
      /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(entry.url);
    const isHls = /\.m3u8(\?|$)/i.test(entry.url) || entry.type.includes('mpegurl');
    const hasNativeVideoMimeOrExt =
      entry.type.startsWith('video/') ||
      entry.type === 'application/mp4' ||
      /\.(mp4|webm|m4v|mov|ogv)(\?|$)/i.test(entry.url);
    if (!isImage && !isHls && hasNativeVideoMimeOrExt) {
      const safe = toSafeHttpUrl(entry.url, link);
      if (safe && !isAdOrTrackerVideoUrl(safe)) {
        return { videoUrl: safe, videoProvider: 'native' };
      }
    }
  }

  // 2. YouTube Atom <yt:videoId>
  const ytId = textVal(item['yt:videoId']).replace(/[^a-zA-Z0-9_-]/g, '');
  if (ytId.length === 11) {
    return {
      videoEmbedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`,
      videoProvider: 'youtube',
      videoExternalId: ytId,
      isVerticalVideo: isYoutubeShortLink,
    };
  }

  // 3. Embedded <video>, <iframe>, or standalone oEmbed video inside RSS HTML body
  const fromHtml = extractVideoFromRssHtml(html, link);
  if (fromHtml.videoUrl || fromHtml.videoEmbedUrl) {
    return fromHtml;
  }

  // 4. <media:player> (top-level or media:group) or item link / guid itself
  const mediaPlayers = [
    ...asRecordArray(item['media:player']),
    ...(mediaGroup && typeof mediaGroup === 'object' ? asRecordArray(mediaGroup['media:player']) : []),
  ];
  for (const p of mediaPlayers) {
    const fromPlayer = normalizeVideoEmbed(String(p['@_url'] || ''));
    if (fromPlayer.videoEmbedUrl || fromPlayer.videoUrl) return fromPlayer;
  }

  const fromLink = normalizeVideoEmbed(link);
  if (fromLink.videoEmbedUrl || fromLink.videoUrl) return fromLink;

  const fromGuid = normalizeVideoEmbed(textVal(item.guid));
  if (fromGuid.videoEmbedUrl || fromGuid.videoUrl) return fromGuid;

  return {};
}

function parseDateIso(raw: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return new Date().toISOString();
  return new Date(parsed).toISOString();
}

function computeReadMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(25, Math.round(words / 210)));
}

function parseFeedDocument(rawText: string, feedUrl: string, feedId: string) {
  const trimmed = rawText.trim();

  // JSON Feed support
  if (trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed) as {
      title?: string;
      description?: string;
      home_page_url?: string;
      items?: Array<{
        id?: string;
        url?: string;
        title?: string;
        content_html?: string;
        content_text?: string;
        summary?: string;
        image?: string;
        banner_image?: string;
        date_published?: string;
        tags?: string[];
        author?: { name?: string };
        authors?: Array<{ name?: string }>;
        attachments?: Array<{ url?: string; mime_type?: string }>;
      }>;
    };
    const items = (json.items || []).slice(0, 35).map((item, idx) => {
      const link = toSafeHttpUrl(item.url, feedUrl) || feedUrl;
      const rawHtml = item.content_html || item.content_text || item.summary || '';
      const { blocks, plainText, firstImage } = htmlToBlocks(rawHtml, link);
      const imageUrl = toSafeHttpUrl(item.image || item.banner_image, link) || firstImage;
      const excerptSource = item.summary ? stripTags(item.summary) : plainText;
      const excerpt = excerptSource.slice(0, 220) + (excerptSource.length > 220 ? '…' : '');
      const videoAttachment = (item.attachments || []).find(
        (att) =>
          (att.mime_type || '').startsWith('video/') ||
          /\.(mp4|webm|m4v|mov)(\?|$)/i.test(att.url || '')
      );
      const videoMeta = videoAttachment?.url
        ? normalizeVideoEmbed(videoAttachment.url)
        : extractVideoFromRssHtml(rawHtml, link);

      return {
        id: item.id || `${feedId}:${link}:${idx}`,
        feedId,
        feedTitle: json.title || new URL(feedUrl).hostname,
        title: (item.title || 'Untitled Story').trim(),
        link,
        author: item.author?.name || item.authors?.[0]?.name || undefined,
        publishedAt: parseDateIso(item.date_published || ''),
        excerpt,
        contentBlocks: blocks,
        plainText,
        imageUrl,
        categories: Array.isArray(item.tags) ? item.tags.slice(0, 5) : [],
        readingTimeMinutes: computeReadMinutes(plainText || excerpt),
        ...videoMeta,
      };
    });

    return {
      feed: {
        title: json.title || new URL(feedUrl).hostname,
        description: json.description || '',
        siteUrl: toSafeHttpUrl(json.home_page_url, feedUrl) || new URL(feedUrl).origin,
      },
      articles: items,
    };
  }

  const parsed = xmlParser.parse(rawText) as Record<string, unknown>;

  // RSS 2.0 / RDF
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const rdf = parsed['rdf:RDF'] as Record<string, unknown> | undefined;
  if (rss?.channel || rdf?.channel) {
    const channel = (rss?.channel || rdf?.channel) as Record<string, unknown>;
    const rawItems = asRecordArray(channel.item || rdf?.item);
    const feedTitle = textVal(channel.title) || new URL(feedUrl).hostname;
    const siteUrl = toSafeHttpUrl(textVal(channel.link), feedUrl) || new URL(feedUrl).origin;
    const description = stripTags(textVal(channel.description));

    const articles = rawItems.slice(0, 35).map((item, idx) => {
      const title = stripTags(textVal(item.title)) || 'Untitled Story';
      const link = toSafeHttpUrl(textVal(item.link), siteUrl) || toSafeHttpUrl(textVal(item.guid), siteUrl) || siteUrl;
      const guid = textVal(item.guid) || link;
      const author = stripTags(textVal(item['dc:creator'] || item.author)) || undefined;
      const pubDate = parseDateIso(textVal(item.pubDate || item['dc:date'] || item.published));
      const mediaGroup = item['media:group'] as Record<string, unknown> | undefined;
      const mediaDesc = mediaGroup ? textVal(mediaGroup['media:description']) : '';
      const fullHtml =
        textVal(item['content:encoded']) ||
        textVal(item.description) ||
        textVal(item.summary) ||
        mediaDesc;
      const { blocks, plainText, firstImage } = htmlToBlocks(fullHtml, link);
      const descText = stripTags(textVal(item.description) || mediaDesc || plainText);
      const excerpt = descText.slice(0, 220) + (descText.length > 220 ? '…' : '');
      const videoMeta = pickMediaVideo(item, fullHtml, link);
      const imageUrl =
        pickMediaImage(item, link) ||
        firstImage ||
        (videoMeta.videoProvider === 'youtube' && videoMeta.videoExternalId
          ? `https://i.ytimg.com/vi/${videoMeta.videoExternalId}/hqdefault.jpg`
          : undefined);
      const categories = asArray(item.category)
        .map((c) => stripTags(textVal(c)))
        .filter(Boolean)
        .slice(0, 5);

      return {
        id: `${feedId}:${guid}:${idx}`,
        feedId,
        feedTitle,
        title,
        link,
        author,
        publishedAt: pubDate,
        excerpt,
        contentBlocks: blocks,
        plainText,
        imageUrl,
        categories,
        readingTimeMinutes: computeReadMinutes(plainText || excerpt),
        ...videoMeta,
      };
    });

    return {
      feed: { title: feedTitle, description, siteUrl },
      articles,
    };
  }

  // Atom 1.0
  const atom = parsed.feed as Record<string, unknown> | undefined;
  if (atom) {
    const feedTitle = stripTags(textVal(atom.title)) || new URL(feedUrl).hostname;
    const siteUrl = pickAtomLink(atom.link, new URL(feedUrl).origin);
    const description = stripTags(textVal(atom.subtitle));
    const entries = asRecordArray(atom.entry);

    const articles = entries.slice(0, 35).map((entry, idx) => {
      const title = stripTags(textVal(entry.title)) || 'Untitled Story';
      const link = pickAtomLink(entry.link, siteUrl);
      const id = textVal(entry.id) || link;
      const authorObj = entry.author as Record<string, unknown> | undefined;
      const author = authorObj ? stripTags(textVal(authorObj.name)) : undefined;
      const pubDate = parseDateIso(textVal(entry.published || entry.updated));
      const mediaGroup = entry['media:group'] as Record<string, unknown> | undefined;
      const mediaDesc = mediaGroup ? textVal(mediaGroup['media:description']) : '';
      const fullHtml = textVal(entry.content) || textVal(entry.summary) || mediaDesc;
      const { blocks, plainText, firstImage } = htmlToBlocks(fullHtml, link);
      const summaryText = stripTags(textVal(entry.summary) || mediaDesc || plainText);
      const excerpt = summaryText.slice(0, 220) + (summaryText.length > 220 ? '…' : '');
      const videoMeta = pickMediaVideo(entry, fullHtml, link);
      const imageUrl =
        pickMediaImage(entry, link) ||
        firstImage ||
        (videoMeta.videoProvider === 'youtube' && videoMeta.videoExternalId
          ? `https://i.ytimg.com/vi/${videoMeta.videoExternalId}/hqdefault.jpg`
          : undefined);
      const categories = asArray(entry.category)
        .map((c) =>
          c && typeof c === 'object'
            ? String((c as Record<string, unknown>)['@_term'] || (c as Record<string, unknown>)['@_label'] || '')
            : textVal(c)
        )
        .filter(Boolean)
        .slice(0, 5);

      return {
        id: `${feedId}:${id}:${idx}`,
        feedId,
        feedTitle,
        title,
        link,
        author: author || undefined,
        publishedAt: pubDate,
        excerpt,
        contentBlocks: blocks,
        plainText,
        imageUrl,
        categories,
        readingTimeMinutes: computeReadMinutes(plainText || excerpt),
        ...videoMeta,
      };
    });

    return {
      feed: { title: feedTitle, description, siteUrl },
      articles,
    };
  }

  throw new Error('The URL did not return a valid RSS, Atom, or JSON feed.');
}

function extractArticleFromHtml(html: string, pageUrl: string) {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const ogImage =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1];
  const ogAuthor =
    html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+property=["']article:author["'][^>]+content=["']([^"']+)["']/i)?.[1];

  // Focus on <article> or <main> if present
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let targetHtml = articleMatch?.[1] || mainMatch?.[1] || html;

  targetHtml = targetHtml
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  const { blocks, plainText, firstImage } = htmlToBlocks(targetHtml, pageUrl);
  const filteredBlocks = blocks.filter((b) => {
    if (b.type === 'p' && b.text && b.text.length < 30 && /cookie|subscribe|sign in|privacy policy/i.test(b.text)) {
      return false;
    }
    return true;
  });

  const videoMeta = extractVideoFromArticlePage(html, pageUrl);

  return {
    title: ogTitle ? stripTags(ogTitle) : undefined,
    author: ogAuthor ? stripTags(ogAuthor) : undefined,
    imageUrl: toSafeHttpUrl(ogImage, pageUrl) || firstImage,
    contentBlocks: filteredBlocks.slice(0, 120),
    plainText,
    readingTimeMinutes: computeReadMinutes(plainText),
    ...videoMeta,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/rss/discover', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Please provide a website or RSS feed URL.' });
        return;
      }

      const { text, finalUrl, contentType } = await safeFetchText(rawUrl);
      const trimmed = text.trim();

      // Check if URL itself is already an RSS/Atom/JSON feed
      if (
        contentType.includes('xml') ||
        contentType.includes('rss') ||
        contentType.includes('atom') ||
        contentType.includes('feed+json') ||
        trimmed.startsWith('<?xml') ||
        trimmed.startsWith('<rss') ||
        trimmed.startsWith('<feed') ||
        trimmed.startsWith('<rdf:RDF') ||
        (trimmed.startsWith('{') && trimmed.includes('"items"'))
      ) {
        const parsed = parseFeedDocument(text, finalUrl, 'preview');
        const videoCount = parsed.articles.filter((a) => Boolean(a.videoUrl || a.videoEmbedUrl)).length;
        const kind =
          finalUrl.includes('youtube.com/feeds/videos.xml') ||
          (parsed.articles.length > 0 && videoCount >= Math.ceil(parsed.articles.length * 0.5))
            ? 'video'
            : 'news';
        res.json({
          feeds: [
            {
              url: finalUrl,
              title: parsed.feed.title,
              description: parsed.feed.description,
              siteUrl: parsed.feed.siteUrl,
              articleCount: parsed.articles.length,
              kind,
            },
          ],
        });
        return;
      }

      // Parse HTML <link rel="alternate"> tags for RSS/Atom/JSON feeds
      const discovered: Array<{ url: string; title: string; type: string }> = [];
      const linkRegex = /<link\b([^>]+)>/gi;
      let match: RegExpExecArray | null;
      while ((match = linkRegex.exec(text)) !== null) {
        const attrs = match[1];
        const rel = attrs.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
        const type = attrs.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
        const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
        const title = attrs.match(/\btitle=["']([^"']+)["']/i)?.[1] || '';
        if (
          rel.includes('alternate') &&
          (type.includes('rss') || type.includes('atom') || type.includes('xml') || type.includes('feed+json'))
        ) {
          const safeHref = toSafeHttpUrl(href, finalUrl);
          if (safeHref && !discovered.some((d) => d.url === safeHref)) {
            discovered.push({
              url: safeHref,
              title: title ? decodeHtmlEntities(title) : new URL(safeHref).hostname,
              type,
            });
          }
        }
      }

      // YouTube channel / handle fallback discovery
      if (discovered.length === 0 && /youtube\.com/i.test(finalUrl)) {
        const ytChannelMatch =
          finalUrl.match(/\/channel\/(UC[a-zA-Z0-9_-]{20,})/) ||
          text.match(/"channelId":"(UC[a-zA-Z0-9_-]{20,})"/) ||
          text.match(/youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{20,})/);
        if (ytChannelMatch?.[1]) {
          discovered.push({
            url: `https://www.youtube.com/feeds/videos.xml?channel_id=${ytChannelMatch[1]}`,
            title: 'YouTube Channel Feed',
            type: 'application/atom+xml',
          });
        }
      }

      // Fallback probe common feed paths if HTML didn't advertise any
      if (discovered.length === 0) {
        const origin = new URL(finalUrl).origin;
        const probes = [`${origin}/feed`, `${origin}/rss.xml`, `${origin}/atom.xml`, `${origin}/feed.xml`, `${origin}/rss`];
        for (const probeUrl of probes) {
          try {
            const probeRes = await safeFetchText(probeUrl);
            const parsed = parseFeedDocument(probeRes.text, probeRes.finalUrl, 'probe');
            if (parsed.articles.length > 0) {
              discovered.push({
                url: probeRes.finalUrl,
                title: parsed.feed.title,
                type: 'application/rss+xml',
              });
              break;
            }
          } catch {
            // Try next probe
          }
        }
      }

      if (discovered.length === 0) {
        res.status(404).json({ error: 'No RSS or Atom feeds were found on that website. Try pasting the direct RSS XML URL.' });
        return;
      }

      // Validate the first few discovered feeds to enrich metadata
      const enriched = [];
      for (const candidate of discovered.slice(0, 4)) {
        try {
          const feedRes = await safeFetchText(candidate.url);
          const parsed = parseFeedDocument(feedRes.text, feedRes.finalUrl, 'preview');
          const videoCount = parsed.articles.filter((a) => Boolean(a.videoUrl || a.videoEmbedUrl)).length;
          const kind =
            feedRes.finalUrl.includes('youtube.com/feeds/videos.xml') ||
            (parsed.articles.length > 0 && videoCount >= Math.ceil(parsed.articles.length * 0.5))
              ? 'video'
              : 'news';
          enriched.push({
            url: feedRes.finalUrl,
            title: parsed.feed.title || candidate.title,
            description: parsed.feed.description,
            siteUrl: parsed.feed.siteUrl,
            articleCount: parsed.articles.length,
            kind,
          });
        } catch {
          enriched.push({
            url: candidate.url,
            title: candidate.title,
            description: '',
            siteUrl: finalUrl,
            articleCount: 0,
            kind: candidate.url.includes('youtube.com/feeds/videos.xml') ? 'video' : 'news',
          });
        }
      }

      res.json({ feeds: enriched });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to inspect URL.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rss/fetch', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const feedId = typeof req.body?.feedId === 'string' ? req.body.feedId.trim() : 'custom';
      const includeShorts = req.body?.includeShorts !== false;
      if (!url) {
        res.status(400).json({ error: 'Missing feed URL.' });
        return;
      }
      const { text, finalUrl } = await safeFetchText(url);
      const parsed = parseFeedDocument(text, finalUrl, feedId);

      // For subscribed YouTube channels (channel_id=UC...), also fetch the dedicated UUSH Shorts playlist
      // when includeShorts is enabled so Shorts aren't crowded out by long-form uploads.
      const ytChannelMatch = includeShorts
        ? finalUrl.match(/youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{20,})/i)
        : null;
      if (ytChannelMatch?.[1]) {
        const shortsPlaylistUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH${ytChannelMatch[1].slice(2)}`;
        try {
          const shortsRes = await safeFetchText(shortsPlaylistUrl);
          const shortsParsed = parseFeedDocument(shortsRes.text, shortsRes.finalUrl, `${feedId}:shorts`);
          const seenIds = new Set(
            parsed.articles.map((a) => a.videoExternalId || a.link)
          );
          const mergedArticles = [...parsed.articles];
          for (const shortItem of shortsParsed.articles) {
            const key = shortItem.videoExternalId || shortItem.link;
            if (seenIds.has(key)) continue;
            seenIds.add(key);
            mergedArticles.push({
              ...shortItem,
              feedId,
              feedTitle: parsed.feed.title,
              isVerticalVideo: true,
            });
          }
          mergedArticles.sort(
            (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
          );
          res.json({
            feed: parsed.feed,
            articles: mergedArticles.slice(0, 35),
          });
          return;
        } catch {
          // Fall back to main channel feed if channel has no Shorts playlist
        }
      }

      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch RSS feed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/article/extract', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'Missing article URL.' });
        return;
      }
      const { text, finalUrl } = await safeFetchText(url);
      const extracted = extractArticleFromHtml(text, finalUrl);
      res.json(extracted);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to extract article content.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/articles/probe-videos', async (req, res) => {
    try {
      const rawItems: unknown[] = Array.isArray(req.body?.articles) ? req.body.articles : [];
      const candidates: Array<{ id: string; url: string }> = rawItems
        .filter(
          (item: unknown): item is { id: string; url: string } =>
            Boolean(item) &&
            typeof (item as { id?: unknown }).id === 'string' &&
            typeof (item as { url?: unknown }).url === 'string'
        )
        .filter((item: { id: string; url: string }) => !/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(item.url))
        .slice(0, 12);

      const results: Array<{ id: string } & VideoMetadata> = [];
      const batchSize = 4;

      for (let i = 0; i < candidates.length; i += batchSize) {
        const batch = candidates.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map(async (item: { id: string; url: string }) => {
            try {
              const { text, finalUrl } = await safeFetchText(item.url);
              const video = extractVideoFromArticlePage(text, finalUrl);
              return { id: item.id, ...video };
            } catch {
              return { id: item.id };
            }
          })
        );
        results.push(...batchResults);
      }

      res.json({ results });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to probe videos.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/article/summarize', async (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const source = typeof req.body?.source === 'string' ? req.body.source.trim() : '';
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      let content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

      if (!title && !content && !url) {
        res.status(400).json({ error: 'Missing article content to summarize.' });
        return;
      }

      // If the RSS item only had a short excerpt, attempt to extract full article text first
      if (content.length < 240 && url) {
        try {
          const { text, finalUrl } = await safeFetchText(url);
          const extracted = extractArticleFromHtml(text, finalUrl);
          if (extracted.plainText && extracted.plainText.length > content.length) {
            content = extracted.plainText;
          }
        } catch {
          // Fall back to existing title + excerpt if upstream refuses extraction
        }
      }

      const boundedContent = content.slice(0, 18000);
      if (boundedContent.length < 20 && title.length < 10) {
        res.status(400).json({ error: 'Not enough article text available to summarize.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        title ? `Headline: ${title}` : '',
        source ? `Publication: ${source}` : '',
        '',
        'Article Text:',
        boundedContent || title,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a concise editorial news editor. Summarize the provided article into exactly 3 factual, scannable bullet points. Each bullet must be one clear sentence (maximum 28 words) capturing a distinct key point from the article without speculation or filler.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exactly 3 concise factual takeaway bullets.',
              },
            },
            required: ['bullets'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as { bullets?: unknown };
      const bullets = Array.isArray(parsed.bullets)
        ? parsed.bullets
            .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
            .map((b) => b.trim())
            .slice(0, 3)
        : [];

      if (bullets.length === 0) {
        res.status(502).json({ error: 'Summary could not be generated for this article.' });
        return;
      }

      res.json({ bullets });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : '';
      const status = rawMessage.includes('GEMINI_API_KEY')
        ? 500
        : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
          ? 429
          : rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
            ? 403
            : 502;
      const friendlyMessage =
        status === 429
          ? 'TL;DR service is busy. Please try again shortly.'
          : 'Unable to generate TL;DR right now.';
      res.status(status).json({ error: friendlyMessage });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
          export const ErrorOverlay = class {};
          export function createHotContext() {
            return {
              accept() {},
              dispose() {},
              prune() {},
              decline() {},
              invalidate() {},
              on() {},
              off() {},
              send() {},
            };
          }
          export function injectQuery(url) { return url; }
          export function updateStyle(id, content) {
            let style = document.querySelector('style[data-vite-dev-id="' + CSS.escape(id) + '"]');
            if (!style) {
              style = document.createElement('style');
              style.setAttribute('type', 'text/css');
              style.setAttribute('data-vite-dev-id', id);
              style.textContent = content;
              document.head.appendChild(style);
            } else if (style.textContent !== content) {
              style.textContent = content;
            }
          }
          export function removeStyle(id) {
            const style = document.querySelector('style[data-vite-dev-id="' + CSS.escape(id) + '"]');
            if (style) style.remove();
          }
        `);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Folio server:', err);
  process.exit(1);
});
