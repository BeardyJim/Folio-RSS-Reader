import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, LogIn, Share2, Sparkles, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { BLUEPRINT_LIMITS, createSharedStory } from '../lib/cloudStore';
import { Article, CustomMagazine } from '../types/news';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  article?: Article | null;
  magazine?: CustomMagazine | null;
}

const MASTODON_INSTANCE_KEY = 'folio_mastodon_instance_v1';

function normalizeMastodonHost(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^@?[^@]+@/, '')
    .split('/')[0]
    .replace(/[^a-zA-Z0-9.-]/g, '')
    .toLowerCase();
  return trimmed && trimmed.includes('.') ? trimmed : 'mastodon.social';
}

const BlueskyIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="#0285FF" aria-hidden="true">
    <path d="M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026Z" />
  </svg>
);

const MastodonIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="#6364FF" aria-hidden="true">
    <path d="M21.327 8.566c0-4.339-2.843-5.61-2.843-5.61-1.433-.658-3.894-.935-6.451-.956h-.063c-2.557.021-5.016.298-6.45.956 0 0-2.843 1.272-2.843 5.61 0 .993-.019 2.181.012 3.441.103 4.243.778 8.425 4.701 9.463 1.809.479 3.362.579 4.612.51 2.268-.126 3.541-.809 3.541-.809l-.075-1.646s-1.621.511-3.441.449c-1.804-.062-3.707-.194-3.999-2.409a4.523 4.523 0 0 1-.04-.621s1.77.433 4.014.536c1.372.063 2.658-.08 3.965-.236 2.506-.299 4.688-1.843 4.962-3.254.434-2.223.398-5.424.398-5.424zm-3.353 5.59h-2.081V9.057c0-1.075-.452-1.62-1.357-1.62-1 0-1.501.647-1.501 1.927v2.79h-2.069V9.364c0-1.28-.501-1.927-1.502-1.927-.905 0-1.357.545-1.357 1.62v5.099H6.026V8.903c0-1.074.273-1.927.823-2.558.566-.631 1.307-.955 2.228-.955 1.065 0 1.872.409 2.405 1.228l.518.869.519-.869c.533-.819 1.34-1.228 2.405-1.228.92 0 1.662.324 2.228.955.55.631.822 1.484.822 2.558v5.253z" />
  </svg>
);

const FacebookIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="#1877F2" aria-hidden="true">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const LinkedInIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="#0A66C2" aria-hidden="true">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  article,
  magazine,
}) => {
  const { user, profile, authBusy, signInWithGoogle } = useFirebase();
  const [shareNote, setShareNote] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'source' | 'folio' | 'mag' | null>(null);
  const [creating, setCreating] = useState(false);
  const [showMastodonPicker, setShowMastodonPicker] = useState(false);
  const [mastodonInstance, setMastodonInstance] = useState<string>(() => {
    try {
      return localStorage.getItem(MASTODON_INSTANCE_KEY) || 'mastodon.social';
    } catch {
      return 'mastodon.social';
    }
  });

  useEffect(() => {
    setShareNote('');
    setGeneratedUrl(null);
    setCopiedKey(null);
    setShowMastodonPicker(false);
  }, [isOpen, article?.id, magazine?.id]);

  if (!isOpen || (!article && !magazine)) return null;

  const copyText = async (text: string, key: 'source' | 'folio' | 'mag') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const nativeShare = async (title: string, url: string) => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // User cancelled share sheet
      }
    }
  };

  const magazineUrl = magazine
    ? `${window.location.origin}/?magazine=${encodeURIComponent(magazine.id)}`
    : '';

  const activeShareUrl = magazine ? magazineUrl : generatedUrl || article?.link || '';
  const activeShareTitle = magazine
    ? `${magazine.title} — Curated on Folio`
    : article?.title || '';
  const composedText = shareNote.trim()
    ? `${shareNote.trim()}\n\n${activeShareTitle}\n${activeShareUrl}`
    : `${activeShareTitle}\n${activeShareUrl}`;

  const blueskyHref = `https://bsky.app/intent/compose?text=${encodeURIComponent(composedText)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(activeShareUrl)}`;
  const linkedInHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(activeShareUrl)}`;
  const cleanMastodonHost = normalizeMastodonHost(mastodonInstance);
  const mastodonHref = `https://${cleanMastodonHost}/share?text=${encodeURIComponent(composedText)}`;

  const handleMastodonInstanceChange = (value: string) => {
    setMastodonInstance(value);
    try {
      localStorage.setItem(MASTODON_INSTANCE_KEY, value);
    } catch {
      // Ignore storage errors
    }
  };

  const handleGenerateFolioLink = async () => {
    if (!user || !article || creating) return;
    setCreating(true);
    try {
      const name = profile?.displayName || user.displayName || 'Folio Reader';
      const shareId = await createSharedStory(user.uid, name, article, shareNote);
      const url = `${window.location.origin}/?story=${encodeURIComponent(shareId)}`;
      setGeneratedUrl(url);
      await copyText(url, 'folio');
    } finally {
      setCreating(false);
    }
  };

  const renderSocialShareButtons = () => (
    <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
      <span className="text-xs font-semibold text-[var(--text-primary)] block">
        Share to Social Platforms
      </span>
      <div className="grid grid-cols-2 gap-2">
        <a
          href={blueskyHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share to Bluesky"
          className="min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors"
        >
          <BlueskyIcon />
          <span>Bluesky</span>
        </a>

        <button
          type="button"
          onClick={() => setShowMastodonPicker((prev) => !prev)}
          aria-expanded={showMastodonPicker}
          aria-label="Share to Mastodon"
          className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
            showMastodonPicker
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]'
          }`}
        >
          <MastodonIcon />
          <span>Mastodon</span>
        </button>

        <a
          href={facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share to Facebook"
          className="min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors"
        >
          <FacebookIcon />
          <span>Facebook</span>
        </a>

        <a
          href={linkedInHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share to LinkedIn"
          className="min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors"
        >
          <LinkedInIcon />
          <span>LinkedIn</span>
        </a>
      </div>

      {showMastodonPicker && (
        <div className="p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center gap-2">
          <input
            type="text"
            value={mastodonInstance}
            onChange={(e) => handleMastodonInstanceChange(e.target.value)}
            placeholder="mastodon.social"
            aria-label="Your Mastodon server domain"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <a
            href={mastodonHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-[#6364FF] text-white text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 shrink-0"
          >
            <span>Post</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
          <div className="min-w-0 pr-3">
            <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
              {magazine ? 'Share Magazine' : 'Share Story'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {magazine ? magazine.title : article?.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {magazine ? (
            <div className="space-y-4">
              {magazine.visibility === 'private' && (
                <div className="px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-600 dark:text-amber-300">
                  This magazine is currently set to Private. Change its visibility to Public in Edit Magazine so recipients can view it.
                </div>
              )}

              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={magazineUrl}
                  aria-label="Magazine share URL"
                  className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-secondary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => copyText(magazineUrl, 'mag')}
                  className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  {copiedKey === 'mag' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'mag' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {renderSocialShareButtons()}

              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  type="button"
                  onClick={() => nativeShare(magazine.title, magazineUrl)}
                  className="w-full py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center gap-2"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share via Device Sheet</span>
                </button>
              )}
            </div>
          ) : article ? (
            <div className="space-y-4">
              {/* Direct publisher link */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Original Publisher Link
                </span>
                <div className="p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center gap-2">
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={article.link}
                    aria-label="Original article link"
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-secondary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(article.link, 'source')}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1 shrink-0"
                  >
                    {copiedKey === 'source' ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'source' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Social Platform Sharing */}
              {renderSocialShareButtons()}

              {/* Folio Reader Shareable Snapshot Link */}
              <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Share as Folio Reader Link (with optional note)
                  </span>
                </div>

                {!user ? (
                  <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-2.5">
                    <p className="text-xs text-[var(--text-muted)]">
                      Sign in with Google to generate a clean Folio Reader share link with your commentary.
                    </p>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={signInWithGoogle}
                      className="px-3.5 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{authBusy ? 'Signing in…' : 'Continue with Google'}</span>
                    </button>
                  </div>
                ) : generatedUrl ? (
                  <div className="space-y-2">
                    <div className="p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)] flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={generatedUrl}
                        aria-label="Folio shareable story URL"
                        className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => copyText(generatedUrl, 'folio')}
                        className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1 shrink-0"
                      >
                        {copiedKey === 'folio' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'folio' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button
                        type="button"
                        onClick={() => nativeShare(article.title, generatedUrl)}
                        className="w-full py-2 rounded-xl border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center gap-1.5"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share via Device Sheet</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      maxLength={BLUEPRINT_LIMITS.noteMax}
                      value={shareNote}
                      onChange={(e) => setShareNote(e.target.value)}
                      placeholder="Add a note for whoever opens this link (optional)..."
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
                    />
                    <button
                      type="button"
                      disabled={creating}
                      onClick={handleGenerateFolioLink}
                      className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      {creating ? 'Creating Link…' : 'Create & Copy Folio Share Link'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
