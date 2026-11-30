import React, { useState } from 'react';
import { Bell, Plus, Send, X } from 'lucide-react';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../lib/notifications';
import { NotificationSettings } from '../types/news';

interface AlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: NotificationSettings;
  onChange: (next: NotificationSettings) => void;
  onSendTestAlert: () => Promise<void>;
}

export const AlertsModal: React.FC<AlertsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  onSendTestAlert,
}) => {
  const [kwInput, setKwInput] = useState('');
  const [permission, setPermission] = useState(getNotificationPermission());
  const [testSent, setTestSent] = useState(false);

  if (!isOpen) return null;

  const handleToggleEnable = async () => {
    if (!settings.enabled) {
      const perm = await requestNotificationPermission();
      setPermission(perm);
      onChange({ ...settings, enabled: true });
    } else {
      onChange({ ...settings, enabled: false });
    }
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = kwInput.trim();
    if (!trimmed) return;
    if (!settings.alertKeywords.includes(trimmed)) {
      onChange({
        ...settings,
        alertKeywords: [...settings.alertKeywords, trimmed],
      });
    }
    setKwInput('');
  };

  const handleRemoveKeyword = (kw: string) => {
    onChange({
      ...settings,
      alertKeywords: settings.alertKeywords.filter((k) => k !== kw),
    });
  };

  const triggerTest = async () => {
    await onSendTestAlert();
    setTestSent(true);
    setTimeout(() => setTestSent(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Breaking News Push Notifications"
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                Breaking Update Alerts
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Push notifications & live banners when breaking stories arrive.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Master Toggle */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Enable Breaking Alerts
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Browser permission:{' '}
                <span className="font-medium text-[var(--text-secondary)]">
                  {permission === 'granted'
                    ? 'Allowed'
                    : permission === 'denied'
                      ? 'Blocked in browser (in-app alerts active)'
                      : permission === 'unsupported'
                        ? 'In-app alerts active'
                        : 'Prompt on enable'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleEnable}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                settings.enabled
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
              }`}
            >
              {settings.enabled ? 'Enabled' : 'Enable'}
            </button>
          </div>

          {/* Filter Rules */}
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Breaking & Priority Only
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Only notify for breaking keywords or priority interest topics
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.breakingOnly}
                onChange={(e) => onChange({ ...settings, breakingOnly: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Match My Interests Only
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Limit push notifications to stories matching your personalized beats
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.matchInterestsOnly}
                onChange={(e) => onChange({ ...settings, matchInterestsOnly: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
          </div>

          {/* Check Interval */}
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Background Check Interval
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onChange({ ...settings, pollIntervalMinutes: mins })}
                  className={`py-2 rounded-xl border text-xs font-medium tabular-nums ${
                    settings.pollIntervalMinutes === mins
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  Every {mins}m
                </button>
              ))}
            </div>
          </div>

          {/* Breaking Keywords */}
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Breaking Trigger Keywords
            </p>
            <form onSubmit={handleAddKeyword} className="flex gap-2 mb-3">
              <input
                type="text"
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                placeholder="Add alert keyword..."
                className="flex-1 h-10 px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {settings.alertKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => handleRemoveKeyword(kw)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span>{kw}</span>
                  <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>
              ))}
            </div>
          </div>

          {/* Test Notification */}
          <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-muted)]">
              Verify push and in-app breaking alerts now
            </span>
            <button
              type="button"
              onClick={triggerTest}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testSent ? 'Alert Sent' : 'Test Breaking Alert'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
