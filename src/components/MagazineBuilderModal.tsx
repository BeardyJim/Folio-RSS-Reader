import React, { useEffect, useState } from 'react';
import { Globe, Lock, X } from 'lucide-react';
import { BLUEPRINT_LIMITS } from '../lib/cloudStore';
import { AccentPalette, CustomMagazine } from '../types/news';

interface MagazineBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMagazine?: CustomMagazine | null;
  onSubmit: (data: {
    title: string;
    description: string;
    coverImageUrl: string;
    accent: AccentPalette;
    visibility: 'public' | 'private';
  }) => Promise<void>;
}

const ACCENT_OPTIONS: Array<{ id: AccentPalette; label: string; swatch: string }> = [
  { id: 'rust', label: 'Editorial Rust', swatch: '#C24124' },
  { id: 'lapis', label: 'Lapis Blue', swatch: '#2B5B84' },
  { id: 'sage', label: 'Sage Olive', swatch: '#2E6F5E' },
  { id: 'plum', label: 'Deep Plum', swatch: '#7C3AED' },
];

export const MagazineBuilderModal: React.FC<MagazineBuilderModalProps> = ({
  isOpen,
  onClose,
  editingMagazine,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [accent, setAccent] = useState<AccentPalette>('rust');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingMagazine) {
      setTitle(editingMagazine.title);
      setDescription(editingMagazine.description);
      setCoverImageUrl(editingMagazine.coverImageUrl);
      setAccent(editingMagazine.accent);
      setVisibility(editingMagazine.visibility);
    } else {
      setTitle('');
      setDescription('');
      setCoverImageUrl('');
      setAccent('rust');
      setVisibility('public');
    }
    setError(null);
  }, [editingMagazine, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title for your magazine.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        coverImageUrl: coverImageUrl.trim(),
        accent,
        visibility,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save magazine.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
              {editingMagazine ? 'Edit Magazine' : 'Create Custom Magazine'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Curate articles into your own themed publication and share it with others.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close magazine editor"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Magazine Title
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={BLUEPRINT_LIMITS.magTitleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend AI & Architecture Digest"
              className="w-full h-10 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Editorial Subtitle / Description
            </label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.magDescMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A brief note on what readers will find in this issue..."
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Cover Image URL (optional — auto-fills from first story)
            </label>
            <input
              type="url"
              maxLength={BLUEPRINT_LIMITS.urlMax}
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Issue Accent
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccent(opt.id)}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                      accent === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span className="truncate">{opt.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Visibility
              </span>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                    visibility === 'public'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>Public (Shareable link)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                    visibility === 'private'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Private (Only you)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {busy ? 'Saving…' : editingMagazine ? 'Save Changes' : 'Create Magazine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
