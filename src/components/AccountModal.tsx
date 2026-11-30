import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Cloud,
  LogIn,
  LogOut,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { BLUEPRINT_LIMITS } from '../lib/cloudStore';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedCount: number;
  magazinesCount: number;
  onOpenMagazines: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  savedCount,
  magazinesCount,
  onOpenMagazines,
}) => {
  const { user, profile, authBusy, authError, signInWithGoogle, signOutUser, updateProfileInfo, clearAuthError } =
    useFirebase();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
    }
  }, [profile, isOpen]);

  if (!isOpen) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    await updateProfileInfo(displayName, bio);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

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
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
              {user ? 'Your Folio Account' : 'Create or Sign In'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Sync saved stories, share links, and publish custom magazines.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {authError && (
            <div className="px-3.5 py-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-500 flex items-center justify-between gap-2">
              <span>{authError}</span>
              <button type="button" onClick={clearAuthError} className="underline shrink-0">
                Dismiss
              </button>
            </div>
          )}

          {!user ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2.5">
                <p className="font-editorial text-base font-medium text-[var(--text-primary)]">
                  Take your reading room everywhere
                </p>
                <ul className="text-xs text-[var(--text-secondary)] space-y-1.5">
                  <li>· Cloud-sync saved stories across desktop, tablet, and foldable devices</li>
                  <li>· Create your own themed magazines with curator notes</li>
                  <li>· Generate instant shareable links for stories and magazine issues</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  const signedIn = await signInWithGoogle();
                  if (signedIn) onClose();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Connecting…' : 'Continue with Google'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* User Identity Header */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                {profile?.photoURL || user.photoURL ? (
                  <img
                    src={profile?.photoURL || user.photoURL || ''}
                    alt={profile?.displayName || 'User avatar'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover bg-[var(--bg-subtle)] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
                    {profile?.displayName || user.displayName || 'Folio Reader'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] truncate">{user.email}</p>
                </div>
              </div>

              {/* Cloud Sync Summary */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-1">
                    <Cloud className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Cloud Saved</span>
                  </div>
                  <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {savedCount} {savedCount === 1 ? 'story' : 'stories'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMagazines();
                  }}
                  className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-left transition-colors"
                >
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-1">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Your Magazines</span>
                  </div>
                  <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {magazinesCount} {magazinesCount === 1 ? 'issue' : 'issues'}
                  </p>
                </button>
              </div>

              {/* Editable Curator Profile */}
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Curator Name (shown on your magazines & shared links)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.displayNameMax}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Short Bio
                  </label>
                  <textarea
                    rows={2}
                    maxLength={BLUEPRINT_LIMITS.bioMax}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What topics do you curate?"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={signOutUser}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="submit"
                    disabled={authBusy || !displayName.trim()}
                    className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Profile Saved</span>
                      </>
                    ) : (
                      <span>Save Profile</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
