import React from 'react';
import { Columns2, Film, LayoutGrid, Moon, Smartphone, Sparkles, Sun, X } from 'lucide-react';
import {
  AccentPalette,
  AppearanceSettings,
  FeedDensity,
  LayoutMode,
  ReaderFontFace,
  ReaderFontSize,
  ReaderLineHeight,
  ThemeSurface,
} from '../types/news';

interface AppearanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  appearance: AppearanceSettings;
  onChange: (next: AppearanceSettings) => void;
  hasHardwareSegments: boolean;
}

const THEMES: Array<{ id: ThemeSurface; label: string; desc: string; swatch: string; ring: string }> = [
  { id: 'light', label: 'Daylight Paper', desc: 'Crisp warm paper', swatch: '#F8F7F4', ring: '#141413' },
  { id: 'sepia', label: 'Warm Sepia', desc: 'Soft archival tint', swatch: '#F3ECE0', ring: '#514237' },
  { id: 'dark', label: 'Slate Dark', desc: 'Low-glare charcoal', swatch: '#121316', ring: '#F2F3F5' },
  { id: 'amoled', label: 'AMOLED Black', desc: 'Pure OLED black', swatch: '#000000', ring: '#FFFFFF' },
  { id: 'system', label: 'Match System', desc: 'Follows device theme', swatch: 'linear-gradient(135deg, #F8F7F4 50%, #121316 50%)', ring: '#78716C' },
];

const ACCENTS: Array<{ id: AccentPalette; label: string; color: string }> = [
  { id: 'rust', label: 'Editorial Rust', color: '#B44323' },
  { id: 'lapis', label: 'Lapis Blue', color: '#1D4ED8' },
  { id: 'sage', label: 'Forest Sage', color: '#15803D' },
  { id: 'plum', label: 'Plum Ink', color: '#7E22CE' },
];

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  isOpen,
  onClose,
  appearance,
  onChange,
  hasHardwareSegments,
}) => {
  if (!isOpen) return null;

  const update = (patch: Partial<AppearanceSettings>) => {
    onChange({ ...appearance, ...patch });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Options and Appearance Settings"
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
              Options & Appearance
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Applies across the feed, story reader, and all settings screens.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-7">
          {/* Dark Mode & Surface Theme */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              {appearance.theme === 'dark' || appearance.theme === 'amoled' ? (
                <Moon className="w-4 h-4 text-[var(--accent)]" />
              ) : (
                <Sun className="w-4 h-4 text-[var(--accent)]" />
              )}
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Theme Surface & Dark Mode
              </h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {THEMES.map((t) => {
                const active = appearance.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update({ theme: t.id })}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg shrink-0 border border-black/15 dark:border-white/20"
                      style={{ background: t.swatch }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {t.label}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{t.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Color */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
              Accent Color
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ACCENTS.map((acc) => {
                const active = appearance.accent === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => update({ accent: acc.id })}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: acc.color }}
                    />
                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {acc.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Foldable Dual-Pane Mode */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Foldable & Pane Layout
              </h3>
              {hasHardwareSegments && (
                <span className="text-xs text-[var(--accent)] font-medium">
                  Dual-screen hinge detected
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'auto', label: 'Auto Foldable', icon: Columns2 },
                  { id: 'split', label: 'Dual-Pane', icon: Columns2 },
                  { id: 'single', label: 'Single Column', icon: Smartphone },
                ] as Array<{ id: LayoutMode; label: string; icon: React.ComponentType<{ className?: string }> }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = appearance.layoutMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update({ layoutMode: opt.id })}
                    className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Feed Density */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <LayoutGrid className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Feed Presentation
              </h3>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'magazine', label: 'Magazine Mosaic' },
                  { id: 'compact', label: 'Compact Tiles' },
                  { id: 'headlines', label: 'Headlines Only' },
                ] as Array<{ id: FeedDensity; label: string }>
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => update({ feedDensity: d.id })}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    appearance.feedDensity === d.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </section>

          {/* Reader Typography */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Story Reader Typography
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-2">Typeface</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'sans', label: 'Calibri / Arial' },
                      { id: 'editorial', label: 'ClearType Serif' },
                    ] as Array<{ id: ReaderFontFace; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => update({ fontFace: f.id })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium ${
                        appearance.fontFace === f.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs text-[var(--text-muted)] mb-2">Line Spacing</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'compact', label: 'Tight' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'relaxed', label: 'Airy' },
                    ] as Array<{ id: ReaderLineHeight; label: string }>
                  ).map((lh) => (
                    <button
                      key={lh.id}
                      type="button"
                      onClick={() => update({ lineHeight: lh.id })}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium ${
                        appearance.lineHeight === lh.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {lh.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--text-muted)] mb-2">Text Size</p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: 'sm', label: 'Small' },
                    { id: 'md', label: 'Medium' },
                    { id: 'lg', label: 'Large' },
                    { id: 'xl', label: 'Extra Large' },
                  ] as Array<{ id: ReaderFontSize; label: string }>
                ).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => update({ fontSize: sz.id })}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium ${
                      appearance.fontSize === sz.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Video Feed */}
          <section className="pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 mb-3">
              <Film className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Video Feed
              </h3>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={appearance.showYoutubeShorts !== false}
              onClick={() => update({ showYoutubeShorts: !(appearance.showYoutubeShorts !== false) })}
              className={`w-full flex items-center justify-between gap-4 p-3.5 rounded-xl border text-left transition-colors ${
                appearance.showYoutubeShorts !== false
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Include YouTube Shorts
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Display vertical YouTube Shorts from your subscribed YouTube channels in the video feed.
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  appearance.showYoutubeShorts !== false
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    appearance.showYoutubeShorts !== false ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>

          {/* AI Features */}
          <section className="pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Features
              </h3>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(appearance.excludeAiFeatures)}
              onClick={() => update({ excludeAiFeatures: !appearance.excludeAiFeatures })}
              className={`w-full flex items-center justify-between gap-4 p-3.5 rounded-xl border text-left transition-colors ${
                appearance.excludeAiFeatures
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Exclude AI features
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Hide TL;DR summaries in articles and stop generating automatic AI summaries.
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  appearance.excludeAiFeatures
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    appearance.excludeAiFeatures ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
