import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  FolderPlus,
  Heart,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Article } from '../types/news';
import { ArticleImage } from './ArticleImage';
import { formatRelativeTime } from './MagazineFeed';

interface VideoFeedProps {
  videos: Article[];
  isRefreshing: boolean;
  isOnline: boolean;
  excludeAiFeatures?: boolean;
  showYoutubeShorts?: boolean;
  onToggleYoutubeShorts?: () => void;
  onRefresh: () => void;
  onOpenFeedManager: () => void;
  onToggleSaveOffline: (article: Article, e?: React.MouseEvent) => void;
  onBoostFeed: (article: Article) => void;
  onAddToMagazine: (article: Article) => void;
  onShareArticle: (article: Article) => void;
  onOpenStory: (article: Article) => void;
}

function formatDurationSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface VideoSlideProps {
  article: Article;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onAutoplayMuted: () => void;
  onToggleSaveOffline: (article: Article, e?: React.MouseEvent) => void;
  onBoostFeed: (article: Article) => void;
  onAddToMagazine: (article: Article) => void;
  onShareArticle: (article: Article) => void;
  onOpenStory: (article: Article) => void;
}

const VideoSlide: React.FC<VideoSlideProps> = ({
  article,
  isActive,
  isMuted,
  onToggleMute,
  onAutoplayMuted,
  onToggleSaveOffline,
  onBoostFeed,
  onAddToMagazine,
  onShareArticle,
  onOpenStory,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const initialMuteRef = useRef<boolean>(isMuted);

  const [isPaused, setIsPaused] = useState(false);
  const [showCenterFeedback, setShowCenterFeedback] = useState<'play' | 'pause' | null>(null);
  const [isLandscapeVideo, setIsLandscapeVideo] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expandedCaption, setExpandedCaption] = useState(false);

  // Reset pause & feedback state when slide leaves or enters view
  useEffect(() => {
    if (isActive) {
      initialMuteRef.current = isMuted;
      setIsPaused(false);
    } else {
      setIsPaused(false);
      setExpandedCaption(false);
      setShowCenterFeedback(null);
    }
  }, [isActive]);

  // Native <video> autoplay / pause lifecycle
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isActive && !isPaused) {
      el.play().catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted playback
        el.muted = true;
        onAutoplayMuted();
        el.play().catch(() => {});
      });
    } else {
      el.pause();
    }
  }, [isActive, isPaused, isMuted, onAutoplayMuted]);

  // YouTube IFrame postMessage mute / play control (no iframe reload)
  useEffect(() => {
    const frame = iframeRef.current;
    if (!isActive || !frame?.contentWindow || article.videoProvider !== 'youtube') return;
    try {
      frame.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: isMuted ? 'mute' : 'unMute',
          args: [],
        }),
        '*'
      );
    } catch {
      // Ignore cross-origin timing before player ready
    }
  }, [isMuted, isActive, article.videoProvider]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!isActive || !frame?.contentWindow || article.videoProvider !== 'youtube') return;
    try {
      frame.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: isPaused ? 'pauseVideo' : 'playVideo',
          args: [],
        }),
        '*'
      );
    } catch {
      // Ignore
    }
  }, [isPaused, isActive, article.videoProvider]);

  const handleTogglePlayPause = () => {
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    setShowCenterFeedback(nextPaused ? 'pause' : 'play');
    setTimeout(() => setShowCenterFeedback(null), 650);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el || !duration) return;
    const next = Number(e.target.value);
    el.currentTime = next;
    setCurrentTime(next);
  };

  const embedSrc = useMemo(() => {
    if (!article.videoEmbedUrl) return undefined;
    try {
      const url = new URL(article.videoEmbedUrl);
      if (article.videoProvider === 'youtube') {
        url.searchParams.set('autoplay', '1');
        url.searchParams.set('mute', initialMuteRef.current ? '1' : '0');
        url.searchParams.set('playsinline', '1');
        url.searchParams.set('enablejsapi', '1');
        url.searchParams.set('rel', '0');
        url.searchParams.set('modestbranding', '1');
        if (article.videoExternalId) {
          url.searchParams.set('loop', '1');
          url.searchParams.set('playlist', article.videoExternalId);
        }
        if (typeof window !== 'undefined') {
          url.searchParams.set('origin', window.location.origin);
        }
      } else if (article.videoProvider === 'vimeo') {
        url.searchParams.set('autoplay', '1');
        url.searchParams.set('muted', initialMuteRef.current ? '1' : '0');
        url.searchParams.set('loop', '1');
      } else {
        // Generic iframe embed (e.g. Dailymotion / Streamable / PeerTube)
        url.searchParams.set('autoplay', '1');
      }
      return url.toString();
    } catch {
      return article.videoEmbedUrl;
    }
  }, [article.videoEmbedUrl, article.videoProvider, article.videoExternalId, isActive]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="h-full w-full flex items-center justify-center sm:py-3 sm:px-4">
      <article
        className={`relative h-full w-full sm:max-w-[440px] sm:max-h-[840px] sm:rounded-2xl overflow-hidden bg-black sm:border sm:border-white/12 sm:shadow-2xl transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isActive ? 'scale-100 opacity-100' : 'scale-[0.95] opacity-60'
        }`}
      >
        {/* Ambient blurred poster backdrop (ensures landscape news clips sit cleanly without awkward black voids) */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <ArticleImage
            src={article.imageUrl}
            alt=""
            category={article.feedCategory}
            sourceName={article.feedTitle}
            className="w-full h-full scale-110 blur-2xl opacity-45"
          />
          <div className="absolute inset-0 bg-black/45" />
        </div>

        {/* Video Playback Stage */}
        <div className="relative z-10 h-full w-full flex items-center justify-center">
          {article.videoUrl ? (
            <>
              <video
                ref={videoRef}
                src={article.videoUrl}
                poster={article.imageUrl}
                playsInline
                loop
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  setDuration(vid.duration || 0);
                  setIsLandscapeVideo(vid.videoWidth > vid.videoHeight);
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onClick={handleTogglePlayPause}
                className={`w-full cursor-pointer ${
                  isLandscapeVideo ? 'max-h-full object-contain' : 'h-full object-cover'
                }`}
              />
              {showCenterFeedback && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white">
                    {showCenterFeedback === 'pause' ? (
                      <Pause className="w-7 h-7" />
                    ) : (
                      <Play className="w-7 h-7 ml-0.5" />
                    )}
                  </div>
                </div>
              )}
            </>
          ) : isActive && embedSrc ? (
            <div
              className={
                article.isVerticalVideo || /youtube\.com\/shorts\//i.test(article.link)
                  ? 'w-full h-full'
                  : 'w-full aspect-video bg-black shadow-2xl'
              }
            >
              <iframe
                ref={iframeRef}
                src={embedSrc}
                title={article.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <div
                className={
                  article.isVerticalVideo || /youtube\.com\/shorts\//i.test(article.link)
                    ? 'w-full h-full overflow-hidden'
                    : 'w-full aspect-video overflow-hidden shadow-2xl'
                }
              >
                <ArticleImage
                  src={article.imageUrl}
                  alt={article.title}
                  category={article.feedCategory}
                  sourceName={article.feedTitle}
                  className="w-full h-full"
                />
              </div>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white">
                  <Play className="w-6 h-6 ml-0.5" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Measured top & bottom contrast scrims */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-20" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/95 via-black/55 to-transparent z-20" />

        {/* Right-Edge Vertical Action Rail (TikTok-style thumb ergonomics) */}
        <div className="absolute right-2.5 bottom-20 sm:bottom-6 z-30 flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => onBoostFeed(article)}
            aria-label={article.liked ? 'Unlike video' : 'Like video'}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border ${
                article.liked
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                  : 'bg-black/45 border-white/20 text-white hover:bg-black/65'
              }`}
            >
              <Heart className="w-5 h-5" fill={article.liked ? 'currentColor' : 'none'} />
            </div>
            <span className="text-[10px] font-medium text-white/90">Boost</span>
          </button>

          <button
            type="button"
            onClick={(e) => onToggleSaveOffline(article, e)}
            aria-label={article.savedOffline ? 'Remove from saved' : 'Save story'}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border ${
                article.savedOffline
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                  : 'bg-black/45 border-white/20 text-white hover:bg-black/65'
              }`}
            >
              {article.savedOffline ? (
                <BookmarkCheck className="w-5 h-5" />
              ) : (
                <Bookmark className="w-5 h-5" />
              )}
            </div>
            <span className="text-[10px] font-medium text-white/90">
              {article.savedOffline ? 'Saved' : 'Save'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onAddToMagazine(article)}
            aria-label="Add video to magazine"
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div className="w-10 h-10 rounded-full bg-black/45 border border-white/20 backdrop-blur-md flex items-center justify-center hover:bg-black/65">
              <FolderPlus className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-medium text-white/90">Curate</span>
          </button>

          <button
            type="button"
            onClick={() => onShareArticle(article)}
            aria-label="Share video"
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div className="w-10 h-10 rounded-full bg-black/45 border border-white/20 backdrop-blur-md flex items-center justify-center hover:bg-black/65">
              <Share2 className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-medium text-white/90">Share</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenStory(article)}
            aria-label="Read full story details"
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div className="w-10 h-10 rounded-full bg-black/45 border border-white/20 backdrop-blur-md flex items-center justify-center hover:bg-black/65">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-medium text-white/90">Story</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-white drop-shadow active:scale-95 transition-transform"
          >
            <div className="w-10 h-10 rounded-full bg-black/45 border border-white/20 backdrop-blur-md flex items-center justify-center hover:bg-black/65">
              {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </div>
            <span className="text-[10px] font-medium text-white/90">
              {isMuted ? 'Muted' : 'Sound'}
            </span>
          </button>
        </div>

        {/* Bottom-Left Editorial Metadata & Caption Overlay */}
        <div className="absolute left-4 right-16 bottom-[72px] sm:bottom-5 z-30 text-white space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs text-white/85 tabular-nums truncate">
            <span className="font-semibold text-white">{article.feedTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{article.feedCategory}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(article.publishedAt)}</span>
          </div>

          <h2 className="font-editorial text-base sm:text-lg font-semibold leading-snug text-balance text-white line-clamp-2 drop-shadow-sm">
            {article.title}
          </h2>

          {article.excerpt && (
            <button
              type="button"
              onClick={() => setExpandedCaption((prev) => !prev)}
              className="text-left block w-full text-xs text-white/80 hover:text-white transition-colors"
            >
              <span className={expandedCaption ? 'line-clamp-5' : 'line-clamp-2'}>
                {article.excerpt}
              </span>
            </button>
          )}

          <div className="flex items-center gap-3 pt-1">
            {article.videoUrl && (
              <button
                type="button"
                onClick={handleTogglePlayPause}
                className="text-xs font-medium text-white/90 hover:text-white flex items-center gap-1"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isPaused ? 'Play' : 'Pause'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenStory(article)}
              className="text-xs font-semibold text-white underline underline-offset-2 hover:text-white/80"
            >
              Read Story
            </button>
            <a
              href={article.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-white/80 hover:text-white flex items-center gap-1"
            >
              <span>Watch Source</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Native Video Scrub Bar */}
          {article.videoUrl && duration > 0 && (
            <div className="pt-1.5 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                aria-label="Seek video playback"
                className="flex-1 h-1 accent-[var(--accent)] cursor-pointer"
              />
              <span className="text-[10px] text-white/80 tabular-nums shrink-0">
                {formatDurationSeconds(currentTime)} / {formatDurationSeconds(duration)}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Accent Progress Hairline for Native Video */}
        {article.videoUrl && (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15 z-30 pointer-events-none">
            <div
              className="h-full bg-[var(--accent)] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </article>
    </div>
  );
};

export const VideoFeed: React.FC<VideoFeedProps> = ({
  videos,
  isRefreshing,
  isOnline,
  excludeAiFeatures = false,
  showYoutubeShorts = true,
  onToggleYoutubeShorts,
  onRefresh,
  onOpenFeedManager,
  onToggleSaveOffline,
  onBoostFeed,
  onAddToMagazine,
  onShareArticle,
  onOpenStory,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const handleAutoplayMuted = useCallback(() => {
    setIsMuted(true);
  }, []);

  const sources = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of videos) {
      if (!map.has(v.feedId)) {
        map.set(v.feedId, v.feedTitle);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [videos]);

  const filteredVideos = useMemo(() => {
    if (selectedSource === 'all') return videos;
    return videos.filter((v) => v.feedId === selectedSource);
  }, [videos, selectedSource]);

  useEffect(() => {
    setActiveIndex(0);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedSource]);

  useEffect(() => {
    if (activeIndex >= filteredVideos.length && filteredVideos.length > 0) {
      setActiveIndex(filteredVideos.length - 1);
    }
  }, [filteredVideos.length, activeIndex]);

  // Observe active snapped slide via IntersectionObserver
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || filteredVideos.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number((entry.target as HTMLElement).dataset.slideIndex);
            if (Number.isFinite(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.6] }
    );

    const children = Array.from(root.children) as HTMLElement[];
    children.forEach((child) => observer.observe(child));

    return () => observer.disconnect();
  }, [filteredVideos]);

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const root = scrollerRef.current;
      if (!root || filteredVideos.length === 0) return;
      const clamped = Math.max(0, Math.min(filteredVideos.length - 1, nextIndex));
      const target = root.children[clamped] as HTMLElement | undefined;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveIndex(clamped);
      }
    },
    [filteredVideos.length]
  );

  // Keyboard navigation (ArrowDown / ArrowUp / j / k / m)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex]);

  const activeVideo = filteredVideos[activeIndex] || null;

  return (
    <div className="h-full w-full bg-[#090A0D] text-white flex overflow-hidden relative">
      {/* Main Vertical TikTok-Style Reel Viewport */}
      <div className="flex-1 min-w-0 h-full relative flex flex-col">
        {/* Top Floating Channel Filter Bar */}
        <div className="absolute top-0 left-0 right-0 z-40 px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pointer-events-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setSelectedSource('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 backdrop-blur-md ${
                selectedSource === 'all'
                  ? 'bg-white text-black'
                  : 'bg-black/45 text-white/85 border border-white/15 hover:bg-black/65'
              }`}
            >
              All Videos
            </button>
            {sources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSelectedSource(src.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 backdrop-blur-md ${
                  selectedSource === src.id
                    ? 'bg-white text-black'
                    : 'bg-black/45 text-white/85 border border-white/15 hover:bg-black/65'
                }`}
              >
                {src.title}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
            {onToggleYoutubeShorts && (
              <button
                type="button"
                onClick={onToggleYoutubeShorts}
                aria-pressed={showYoutubeShorts}
                title={
                  showYoutubeShorts
                    ? 'Hide YouTube Shorts from subscriptions'
                    : 'Include YouTube Shorts from subscriptions'
                }
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap backdrop-blur-md ${
                  showYoutubeShorts
                    ? 'bg-white text-black'
                    : 'bg-black/45 text-white/80 border border-white/15 hover:bg-black/65'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Shorts</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing || !isOnline}
              aria-label="Refresh video channels"
              title="Refresh video channels"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-black/45 border border-white/15 backdrop-blur-md text-white hover:bg-black/65 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenFeedManager}
              className="min-h-[36px] px-3 rounded-lg bg-black/45 border border-white/15 backdrop-blur-md text-xs font-medium text-white hover:bg-black/65 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Channel</span>
            </button>
          </div>
        </div>

        {filteredVideos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
              <Film className="w-7 h-7 text-[var(--accent)]" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-semibold text-white">
                {isRefreshing ? 'Loading video channels…' : 'No videos available yet'}
              </h2>
              <p className="text-xs text-white/65 max-w-sm mt-1">
                Subscribe to YouTube channels, video podcasts, or RSS feeds with video enclosures to watch them in vertical reel mode.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing || !isOnline}
                className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold disabled:opacity-50"
              >
                {isRefreshing ? 'Refreshing…' : 'Refresh Channels'}
              </button>
              <button
                type="button"
                onClick={onOpenFeedManager}
                className="px-4 py-2 rounded-lg border border-white/20 text-white text-xs font-medium hover:bg-white/10"
              >
                Add Video Channel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 relative flex items-center justify-center">
            {/* Scroll-Snap Vertical Container */}
            <div
              ref={scrollerRef}
              className="h-full w-full overflow-y-auto snap-y snap-mandatory overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {filteredVideos.map((video, idx) => (
                <div
                  key={video.id}
                  data-slide-index={idx}
                  className="snap-start snap-always h-full w-full"
                >
                  <VideoSlide
                    article={video}
                    isActive={idx === activeIndex}
                    isMuted={isMuted}
                    onToggleMute={handleToggleMute}
                    onAutoplayMuted={handleAutoplayMuted}
                    onToggleSaveOffline={onToggleSaveOffline}
                    onBoostFeed={onBoostFeed}
                    onAddToMagazine={onAddToMagazine}
                    onShareArticle={onShareArticle}
                    onOpenStory={onOpenStory}
                  />
                </div>
              ))}
            </div>

            {/* Desktop / Tablet Vertical Stepper Controls */}
            <div className="hidden sm:flex flex-col items-center gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-30">
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex - 1)}
                disabled={activeIndex <= 0}
                aria-label="Previous video"
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/20 disabled:opacity-30 transition-colors"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <span className="text-[11px] font-medium text-white/75 tabular-nums py-1">
                {activeIndex + 1} / {filteredVideos.length}
              </span>
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex + 1)}
                disabled={activeIndex >= filteredVideos.length - 1}
                aria-label="Next video"
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/20 disabled:opacity-30 transition-colors"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Cinema Queue & Story Notes Sidebar */}
      {filteredVideos.length > 0 && (
        <aside className="hidden xl:flex w-[340px] shrink-0 border-l border-white/10 bg-[#101216] flex-col overflow-hidden">
          {activeVideo && (
            <div className="p-5 border-b border-white/10 space-y-2.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs text-white/60 tabular-nums">
                <span className="font-semibold text-[var(--accent)]">{activeVideo.feedTitle}</span>
                <span aria-hidden="true">·</span>
                <span>{activeVideo.feedCategory}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(activeVideo.publishedAt)}</span>
              </div>
              <h3 className="font-editorial text-lg font-semibold leading-snug text-white text-balance">
                {activeVideo.title}
              </h3>
              {activeVideo.excerpt && (
                <p className="text-xs text-white/70 leading-relaxed line-clamp-4">
                  {activeVideo.excerpt}
                </p>
              )}
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenStory(activeVideo)}
                  className="px-3.5 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{excludeAiFeatures ? 'Open Full Story' : 'Open Full Story & TL;DR'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between text-xs font-semibold text-white/75 shrink-0">
            <span>Up Next Queue</span>
            <span className="tabular-nums text-white/50">{filteredVideos.length} videos</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/8">
            {filteredVideos.map((vid, idx) => {
              const current = idx === activeIndex;
              return (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => scrollToIndex(idx)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                    current ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="relative w-24 aspect-video rounded-lg overflow-hidden shrink-0 bg-black">
                    <ArticleImage
                      src={vid.imageUrl}
                      alt={vid.title}
                      category={vid.feedCategory}
                      sourceName={vid.feedTitle}
                      className="w-full h-full"
                    />
                    {current && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Play className="w-4 h-4 text-white" fill="currentColor" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-semibold leading-snug line-clamp-2 ${
                        current ? 'text-white' : 'text-white/85'
                      }`}
                    >
                      {vid.title}
                    </p>
                    <p className="text-[11px] text-white/55 mt-1 truncate tabular-nums">
                      {vid.feedTitle} · {formatRelativeTime(vid.publishedAt)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
};
