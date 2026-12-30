import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  Save,
  Search,
} from 'lucide-react';
import {
  filterTopics,
  getDifficultyBadgeStyle,
  getDifficultyLabel,
  parseCodeExamples,
  parseStepExplanations,
  parseTopicResources,
} from './programmingUtils';
import { SyntaxCodeBlock } from './SyntaxCodeBlock';
import { AlertBanner } from '../common/AlertBanner';
import type {
  ProgrammingCatalogLanguageRow,
  ProgrammingDifficulty,
  ProgrammingTopicProgressRow,
  ProgrammingTopicRow,
} from '../../types/database';

interface LearningTopicsTabProps {
  languages: ProgrammingCatalogLanguageRow[];
  topics: ProgrammingTopicRow[];
  progress: ProgrammingTopicProgressRow[];
  selectedLanguageId: string;
  onSelectLanguage: (languageId: string) => void;
  onToggleComplete: (topicId: string, completed: boolean) => Promise<void>;
  onSaveNotes: (topicId: string, notes: string, isCompleted: boolean) => Promise<void>;
  onSaveExampleSnippet: (payload: {
    title: string;
    code: string;
    catalogLanguageId: string | null;
    topicId: string;
    description: string;
  }) => Promise<void>;
}

export function LearningTopicsTab({
  languages,
  topics,
  progress,
  selectedLanguageId,
  onSelectLanguage,
  onToggleComplete,
  onSaveNotes,
  onSaveExampleSnippet,
}: LearningTopicsTabProps) {
  const [difficultyFilter, setDifficultyFilter] = useState<ProgrammingDifficulty | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [savingSnippetIdx, setSavingSnippetIdx] = useState<number | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesStatus, setNotesStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const progressMap = useMemo(() => {
    const map = new Map<string, ProgrammingTopicProgressRow>();
    for (const row of progress) {
      map.set(row.topic_id, row);
    }
    return map;
  }, [progress]);

  const langMap = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages]);

  const categories = useMemo(() => {
    const scoped =
      selectedLanguageId === 'all'
        ? topics
        : topics.filter((t) => (t.catalog_language_id ?? null) === selectedLanguageId);
    return Array.from(
      new Set(
        scoped
          .map((t) => (typeof t.category === 'string' ? t.category.trim() : ''))
          .filter((cat) => cat.length > 0)
      )
    ).sort();
  }, [topics, selectedLanguageId]);

  const filteredTopics = useMemo(
    () =>
      filterTopics(topics, {
        languageId: selectedLanguageId,
        difficulty: difficultyFilter,
        category: categoryFilter,
        query: searchQuery,
      }),
    [topics, selectedLanguageId, difficultyFilter, categoryFilter, searchQuery]
  );

  const activeTopic =
    filteredTopics.find((t) => t.id === selectedTopicId) ?? filteredTopics[0] ?? null;

  const activeLanguage = activeTopic?.catalog_language_id ? langMap.get(activeTopic.catalog_language_id) : undefined;
  const activeProgress = activeTopic ? progressMap.get(activeTopic.id) : undefined;
  const isCompleted = Boolean(activeProgress?.is_completed);
  const activeResources = activeTopic ? parseTopicResources(activeTopic.resources) : [];
  const activeCodeExamples = activeTopic ? parseCodeExamples(activeTopic.code_examples) : [];
  const activeSteps = activeTopic ? parseStepExplanations(activeTopic.step_by_step) : [];
  const savedNotes = activeProgress?.notes ?? '';
  const hasUnsavedNotes = notesDraft !== savedNotes;

  useEffect(() => {
    setNotesDraft(savedNotes);
    setNotesStatus(null);
  }, [activeTopic?.id, savedNotes]);

  useEffect(() => {
    if (categoryFilter !== 'all' && !categories.includes(categoryFilter)) {
      setCategoryFilter('all');
    }
  }, [categoryFilter, categories]);

  const handleToggle = async (topicId: string, nextValue: boolean) => {
    setTogglingId(topicId);
    try {
      await onToggleComplete(topicId, nextValue);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveNotes = async () => {
    if (!activeTopic) return;
    setSavingNotes(true);
    setNotesStatus(null);
    try {
      await onSaveNotes(activeTopic.id, notesDraft, isCompleted);
      setNotesStatus({ type: 'success', message: 'Personal notes saved.' });
    } catch (err: unknown) {
      setNotesStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save notes.',
      });
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics..."
            aria-label="Search topics"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
          />
        </div>

        <select
          value={selectedLanguageId}
          onChange={(e) => {
            onSelectLanguage(e.target.value);
            setCategoryFilter('all');
          }}
          aria-label="Filter by language"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="all">All Languages</option>
          {languages.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.name}
            </option>
          ))}
        </select>

        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as ProgrammingDifficulty | 'all')}
          aria-label="Filter by difficulty"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="all">All Levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {filteredTopics.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No learning topics match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Topic list */}
          <div className="space-y-2 lg:col-span-4">
            {filteredTopics.map((topic) => {
              const lang = topic.catalog_language_id ? langMap.get(topic.catalog_language_id) : undefined;
              const active = activeTopic?.id === topic.id;
              const done = Boolean(progressMap.get(topic.id)?.is_completed);
              const hasNotes = Boolean(progressMap.get(topic.id)?.notes?.trim());
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedTopicId(topic.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{topic.title}</p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {hasNotes && (
                        <FileText
                          aria-label="Has personal notes"
                          className={`h-3.5 w-3.5 ${
                            active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-400'
                          }`}
                        />
                      )}
                      {done ? (
                        <CheckCircle2
                          className={`h-4 w-4 ${
                            active ? 'text-emerald-400 dark:text-emerald-600' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        />
                      ) : (
                        <Circle className="h-4 w-4 opacity-35" />
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        active
                          ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lang?.name ?? (topic.language_id ? 'Personal Topic' : 'General')}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        active ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950' : getDifficultyBadgeStyle(topic.difficulty)
                      }`}
                    >
                      {getDifficultyLabel(topic.difficulty)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Topic detail reader */}
          {activeTopic && (
            <article className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {activeLanguage?.name ?? (activeTopic.language_id ? 'Personal Topic' : 'General')}
                    </span>
                    {activeTopic.category && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {activeTopic.category}
                      </span>
                    )}
                    <span className={`rounded px-2 py-0.5 font-medium ${getDifficultyBadgeStyle(activeTopic.difficulty)}`}>
                      {getDifficultyLabel(activeTopic.difficulty)}
                    </span>
                    {typeof activeTopic.estimated_minutes === 'number' &&
                      activeTopic.estimated_minutes > 0 && (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Clock className="h-3.5 w-3.5" />
                          {activeTopic.estimated_minutes} min
                        </span>
                      )}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {activeTopic.title}
                  </h2>
                  {activeTopic.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {activeTopic.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={togglingId === activeTopic.id}
                  onClick={() => void handleToggle(activeTopic.id, !isCompleted)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {togglingId === activeTopic.id
                    ? 'Updating...'
                    : isCompleted
                      ? 'Completed'
                      : 'Mark Complete'}
                </button>
              </div>

              {activeTopic.content && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Concept Overview
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeTopic.content}
                  </p>
                </div>
              )}

              {/* Code Examples */}
              {activeCodeExamples.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Code Examples
                  </h3>
                  {activeCodeExamples.map((ex, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {ex.title}
                        </p>
                        <button
                          type="button"
                          disabled={savingSnippetIdx === idx}
                          onClick={async () => {
                            setSavingSnippetIdx(idx);
                            try {
                              await onSaveExampleSnippet({
                                title: `${activeTopic.title}: ${ex.title}`,
                                code: ex.code,
                                catalogLanguageId: activeTopic.catalog_language_id ?? null,
                                topicId: activeTopic.id,
                                description: ex.explanation,
                              });
                            } catch {
                              // Parent displays the error banner
                            } finally {
                              setSavingSnippetIdx(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          {savingSnippetIdx === idx ? 'Saving...' : 'Save Snippet'}
                        </button>
                      </div>
                      <SyntaxCodeBlock
                        code={ex.code}
                        languageSlug={activeLanguage?.slug ?? 'javascript'}
                        title={ex.title}
                      />
                      {ex.explanation && (
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {ex.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Step-by-step explanations */}
              {activeSteps.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Step-by-Step Guide
                  </h3>
                  <ol className="space-y-2.5">
                    {activeSteps.map((step) => (
                      <li
                        key={step.step}
                        className="flex gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-950 font-mono text-xs font-semibold text-white dark:bg-white dark:text-slate-950">
                          {step.step}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-slate-950 dark:text-white">
                            {step.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            {step.explanation}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Learning Resources (validated HTTPS links only) */}
              <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Learning Resources
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Verified HTTPS links only
                  </span>
                </div>
                {activeResources.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 px-3.5 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    No curated HTTPS resources are attached to this topic yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {activeResources.map((res, idx) => (
                      <a
                        key={`${res.url}-${idx}`}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex flex-col justify-between gap-1.5 rounded-lg border border-slate-200 p-3.5 transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-600 dark:hover:bg-slate-950"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-slate-950 group-hover:underline dark:text-white">
                            {res.title}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
                        </div>
                        {res.description && (
                          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            {res.description}
                          </p>
                        )}
                        <span className="mt-1 self-start rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {res.type}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Personal Topic Notes */}
              <div className="space-y-2.5 border-t border-slate-200 pt-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="topic-personal-notes"
                      className="text-sm font-semibold text-slate-950 dark:text-white"
                    >
                      Personal Study Notes
                    </label>
                    {hasUnsavedNotes && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Unsaved
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingNotes || !hasUnsavedNotes}
                    onClick={() => void handleSaveNotes()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingNotes ? 'Saving...' : 'Save Notes'}
                  </button>
                </div>
                {notesStatus && (
                  <AlertBanner variant={notesStatus.type}>{notesStatus.message}</AlertBanner>
                )}
                <textarea
                  id="topic-personal-notes"
                  rows={3}
                  maxLength={2000}
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    if (notesStatus) setNotesStatus(null);
                  }}
                  placeholder="Write your own takeaways, edge cases, or exam reminders for this topic..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {activeProgress?.updated_at && savedNotes
                      ? `Last saved ${new Date(activeProgress.updated_at).toLocaleDateString()}`
                      : 'Private to your account'}
                  </span>
                  <span className="font-mono tabular-nums">{notesDraft.length}/2000</span>
                </div>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
