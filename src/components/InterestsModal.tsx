import React, { useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import { INTEREST_TOPICS } from '../data/defaultFeeds';
import { CustomTopic, InterestProfile } from '../types/news';

interface InterestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  interests: InterestProfile;
  onChange: (next: InterestProfile) => void;
}

export const InterestsModal: React.FC<InterestsModalProps> = ({
  isOpen,
  onClose,
  interests,
  onChange,
}) => {
  const [keywordInput, setKeywordInput] = useState('');
  const [muteInput, setMuteInput] = useState('');
  const [topicNameInput, setTopicNameInput] = useState('');
  const [topicKeywordsInput, setTopicKeywordsInput] = useState('');

  if (!isOpen) return null;

  const customTopics = interests.customTopics || [];

  const setTopicWeight = (topicId: string, weight: number) => {
    onChange({
      ...interests,
      topicWeights: {
        ...interests.topicWeights,
        [topicId]: weight,
      },
    });
  };

  const handleCreateCustomTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const label = topicNameInput.trim();
    if (!label) return;
    const keywords = topicKeywordsInput
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    const effectiveKeywords = keywords.length > 0 ? keywords : [label.toLowerCase()];
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTopic: CustomTopic = { id, label, keywords: effectiveKeywords };

    onChange({
      ...interests,
      customTopics: [newTopic, ...customTopics],
      topicWeights: {
        ...interests.topicWeights,
        [id]: 2,
      },
    });
    setTopicNameInput('');
    setTopicKeywordsInput('');
  };

  const handleDeleteCustomTopic = (topicId: string) => {
    const nextWeights = { ...interests.topicWeights };
    delete nextWeights[topicId];
    onChange({
      ...interests,
      customTopics: customTopics.filter((t) => t.id !== topicId),
      topicWeights: nextWeights,
    });
  };

  const addKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keywordInput.trim();
    if (!trimmed) return;
    if (!interests.customKeywords.includes(trimmed)) {
      onChange({
        ...interests,
        customKeywords: [...interests.customKeywords, trimmed],
      });
    }
    setKeywordInput('');
  };

  const removeKeyword = (kw: string) => {
    onChange({
      ...interests,
      customKeywords: interests.customKeywords.filter((k) => k !== kw),
    });
  };

  const addMutedKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = muteInput.trim();
    if (!trimmed) return;
    if (!interests.mutedKeywords.includes(trimmed)) {
      onChange({
        ...interests,
        mutedKeywords: [...interests.mutedKeywords, trimmed],
      });
    }
    setMuteInput('');
  };

  const removeMutedKeyword = (kw: string) => {
    onChange({
      ...interests,
      mutedKeywords: interests.mutedKeywords.filter((k) => k !== kw),
    });
  };

  const allTopics = [
    ...customTopics.map((t) => ({ ...t, isCustom: true })),
    ...INTEREST_TOPICS.map((t) => ({ ...t, isCustom: false })),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Personalize Interests"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                Personalize Your "For You" Feed
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Create custom topics, prioritize beats, and mute keywords you want hidden.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close interests"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-7">
          {/* Create Custom Topic */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Create Custom Topic
            </h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              Define a personalized beat with matching keywords to surface relevant stories across all your feeds.
            </p>
            <form onSubmit={handleCreateCustomTopic} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={topicNameInput}
                onChange={(e) => setTopicNameInput(e.target.value)}
                placeholder="Topic name (e.g. Robotics)"
                className="sm:col-span-4 h-10 px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <input
                type="text"
                value={topicKeywordsInput}
                onChange={(e) => setTopicKeywordsInput(e.target.value)}
                placeholder="Keywords: humanoid, actuator, lidar"
                className="sm:col-span-6 h-10 px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!topicNameInput.trim()}
                className="sm:col-span-2 h-10 px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center justify-center gap-1 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Create</span>
              </button>
            </form>
          </section>

          {/* Topic Weights */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
              Editorial Beats & Custom Topics
            </h3>
            <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl bg-[var(--bg-canvas)]">
              {allTopics.map((topic) => {
                const weight = interests.topicWeights[topic.id] ?? 0;
                return (
                  <div
                    key={topic.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {topic.label}
                        {topic.isCustom && (
                          <span className="ml-2 text-[11px] font-normal text-[var(--accent)]">
                            Custom
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {topic.keywords.slice(0, 6).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-subtle)]">
                        {[
                          { val: 0, label: 'Off' },
                          { val: 1, label: 'Follow' },
                          { val: 2, label: 'Priority' },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setTopicWeight(topic.id, opt.val)}
                            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                              weight === opt.val
                                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {topic.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomTopic(topic.id)}
                          aria-label={`Delete custom topic ${topic.label}`}
                          title="Delete custom topic"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-[var(--bg-subtle)] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tracked Keywords */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Tracked Keywords
            </h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              Stories mentioning these terms rise to the top of your personalized feed.
            </p>
            <form onSubmit={addKeyword} className="flex gap-2 mb-3">
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="e.g. robotics, typography, fusion"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {interests.customKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => removeKeyword(kw)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span>{kw}</span>
                  <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>
              ))}
              {interests.customKeywords.length === 0 && (
                <span className="text-xs text-[var(--text-muted)]">No tracked keywords yet.</span>
              )}
            </div>
          </section>

          {/* Muted Keywords */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Muted Keywords
            </h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              Hide stories containing these words from your personalized feed.
            </p>
            <form onSubmit={addMutedKeyword} className="flex gap-2 mb-3">
              <input
                type="text"
                value={muteInput}
                onChange={(e) => setMuteInput(e.target.value)}
                placeholder="e.g. spoiler, crypto"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Mute
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {interests.mutedKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => removeMutedKeyword(kw)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  <span>{kw}</span>
                  <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>
              ))}
              {interests.mutedKeywords.length === 0 && (
                <span className="text-xs text-[var(--text-muted)]">No muted keywords.</span>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
