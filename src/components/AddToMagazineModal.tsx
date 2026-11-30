import React, { useState } from 'react';
import { BookOpen, Check, Globe, Lock, LogIn, Plus, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { BLUEPRINT_LIMITS } from '../lib/cloudStore';
import { Article, CustomMagazine } from '../types/news';

interface AddToMagazineModalProps {
  isOpen: boolean;
  article: Article | null;
  magazines: CustomMagazine[];
  onClose: () => void;
  onAddArticle: (magazine: CustomMagazine, article: Article, note: string) => Promise<'added' | 'updated'>;
  onQuickCreateMagazine: (title: string, visibility: 'public' | 'private') => Promise<CustomMagazine>;
}

export const AddToMagazineModal: React.FC<AddToMagazineModalProps> = ({
  isOpen,
  article,
  magazines,
  onClose,
  onAddArticle,
  onQuickCreateMagazine,
}) => {
  const { user, authBusy, signInWithGoogle } = useFirebase();
  const [curatorNote, setCuratorNote] = useState('');
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickVisibility, setQuickVisibility] = useState<'public' | 'private'>('public');

  if (!isOpen || !article) return null;

  const handleAdd = async (mag: CustomMagazine) => {
    setBusyId(mag.id);
    try {
      await onAddArticle(mag, article, curatorNote);
      setAddedIds((prev) => ({ ...prev, [mag.id]: true }));
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setBusyId('quick');
    try {
      const created = await onQuickCreateMagazine(quickTitle.trim(), quickVisibility);
      await onAddArticle(created, article, curatorNote);
      setAddedIds((prev) => ({ ...prev, [created.id]: true }));
      setQuickTitle('');
      setShowQuickCreate(false);
    } finally {
      setBusyId(null);
    }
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
          <div className="min-w-0 pr-3">
            <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
              Add to Magazine
            </h2>
            <p className="text-xs text-[var(--text-muted)] truncate">{article.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add to magazine modal"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!user ? (
            <div className="space-y-4 text-center py-2">
              <p className="text-sm text-[var(--text-secondary)]">
                Sign in with Google to create custom magazines and curate stories across your devices.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={signInWithGoogle}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold hover:opacity-90 flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Signing in…' : 'Continue with Google'}</span>
              </button>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Curator Note (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.noteMax}
                  value={curatorNote}
                  onChange={(e) => setCuratorNote(e.target.value)}
                  placeholder="Why this story belongs in the issue..."
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
                />
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {magazines.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-3 text-center">
                    You have not created a magazine yet. Create your first one below.
                  </p>
                ) : (
                  magazines.map((mag) => {
                    const isAdded = Boolean(addedIds[mag.id]);
                    const isBusy = busyId === mag.id;
                    return (
                      <div
                        key={mag.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {mag.title}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] mt-0.5">
                            {mag.visibility === 'public' ? (
                              <Globe className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                            <span>{mag.visibility === 'public' ? 'Public' : 'Private'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{mag.articleCount} stories</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdd(mag)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 ${
                            isAdded
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Added</span>
                            </>
                          ) : (
                            <span>{isBusy ? 'Adding…' : 'Add'}</span>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {showQuickCreate || magazines.length === 0 ? (
                <form
                  onSubmit={handleQuickCreate}
                  className="p-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] space-y-2.5"
                >
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.magTitleMax}
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="New magazine title..."
                    className="w-full h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickVisibility('public')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                          quickVisibility === 'public'
                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickVisibility('private')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                          quickVisibility === 'private'
                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Private
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busyId === 'quick' || !quickTitle.trim()}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold disabled:opacity-50"
                    >
                      {busyId === 'quick' ? 'Creating…' : 'Create & Add'}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowQuickCreate(true)}
                  className="w-full py-2 rounded-xl border border-dashed border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Magazine</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
