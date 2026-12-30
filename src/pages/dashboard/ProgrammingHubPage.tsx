import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Code2,
  History,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { LearningTopicsTab } from '../../components/programming/LearningTopicsTab';
import { PracticeProblemsTab } from '../../components/programming/PracticeProblemsTab';
import { SnippetsTab } from '../../components/programming/SnippetsTab';
import { SyntaxCodeBlock } from '../../components/programming/SyntaxCodeBlock';
import {
  computeLanguageProgress,
  computeProgrammingStats,
  getDifficultyBadgeStyle,
  getDifficultyLabel,
} from '../../components/programming/programmingUtils';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  createCodeSnippet,
  deleteCodeSnippet,
  deleteCodingPracticeLog,
  fetchCodeSnippets,
  fetchCodingPracticeLogs,
  fetchProgrammingLanguages,
  fetchProgrammingProblems,
  fetchProgrammingTopicProgress,
  fetchProgrammingTopics,
  logCodingPracticeAttempt,
  saveTopicNotes,
  setTopicCompletion,
  type SaveSnippetInput,
} from '../../services/programmingService';
import type {
  CodeSnippetRow,
  CodingPracticeLogRow,
  CodingPracticeStatus,
  ProgrammingCatalogLanguageRow,
  ProgrammingDifficulty,
  ProgrammingProblemRow,
  ProgrammingTopicProgressRow,
  ProgrammingTopicRow,
} from '../../types/database';

type HubTab = 'topics' | 'practice' | 'snippets' | 'history';

export function ProgrammingHubPage() {
  useDocumentTitle('Programming Hub');
  const { session } = useAuth();

  const [activeTab, setActiveTab] = useState<HubTab>('topics');
  const [selectedLanguageId, setSelectedLanguageId] = useState('all');

  const [languages, setLanguages] = useState<ProgrammingCatalogLanguageRow[]>([]);
  const [topics, setTopics] = useState<ProgrammingTopicRow[]>([]);
  const [topicProgress, setTopicProgress] = useState<ProgrammingTopicProgressRow[]>([]);
  const [problems, setProblems] = useState<ProgrammingProblemRow[]>([]);
  const [snippets, setSnippets] = useState<CodeSnippetRow[]>([]);
  const [logs, setLogs] = useState<CodingPracticeLogRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<CodingPracticeStatus | 'all'>('all');
  const [historyDifficultyFilter, setHistoryDifficultyFilter] = useState<ProgrammingDifficulty | 'all'>('all');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [langRows, topicRows, progressRows, problemRows, snippetRows, logRows] =
        await Promise.all([
          fetchProgrammingLanguages(),
          fetchProgrammingTopics(),
          fetchProgrammingTopicProgress(),
          fetchProgrammingProblems(),
          fetchCodeSnippets(),
          fetchCodingPracticeLogs(),
        ]);
      setLanguages(langRows);
      setTopics(topicRows);
      setTopicProgress(progressRows);
      setProblems(problemRows);
      setSnippets(snippetRows);
      setLogs(logRows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Programming Hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const langMap = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages]);
  const stats = useMemo(
    () => computeProgrammingStats(topics, topicProgress, problems, logs),
    [topics, topicProgress, problems, logs]
  );
  const languageProgress = useMemo(
    () => computeLanguageProgress(languages, topics, topicProgress, problems, logs),
    [languages, topics, topicProgress, problems, logs]
  );
  const filteredHistoryLogs = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (selectedLanguageId !== 'all' && entry.language_id !== selectedLanguageId) return false;
      if (historyStatusFilter !== 'all' && entry.status !== historyStatusFilter) return false;
      if (historyDifficultyFilter !== 'all' && entry.difficulty !== historyDifficultyFilter) return false;
      if (q) {
        const hay = `${entry.problem_title} ${entry.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, selectedLanguageId, historyStatusFilter, historyDifficultyFilter, historySearchQuery]);
  const hasHistoryFilters =
    selectedLanguageId !== 'all' ||
    historyStatusFilter !== 'all' ||
    historyDifficultyFilter !== 'all' ||
    historySearchQuery.trim().length > 0;

  const handleToggleTopic = async (topicId: string, completed: boolean) => {
    setError(null);
    try {
      const updated = await setTopicCompletion(topicId, completed);
      setTopicProgress((prev) => {
        const idx = prev.findIndex((p) => p.topic_id === topicId);
        if (idx === -1) return [...prev, updated];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
      setFeedback(completed ? 'Topic marked completed.' : 'Topic marked incomplete.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update topic completion.');
    }
  };

  const handleSaveTopicNotes = async (
    topicId: string,
    notes: string,
    isCompleted: boolean
  ) => {
    const updated = await saveTopicNotes(topicId, notes, isCompleted);
    setTopicProgress((prev) => {
      const idx = prev.findIndex((p) => p.topic_id === topicId);
      if (idx === -1) return [...prev, updated];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  };

  const handleSaveSnippet = async (input: SaveSnippetInput) => {
    setError(null);
    try {
      const created = await createCodeSnippet(input);
      setSnippets((prev) => [created, ...prev]);
      setFeedback(`Saved snippet "${created.title}".`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save snippet.');
      throw err;
    }
  };

  const handleDeleteSnippet = async (snippetId: string) => {
    setError(null);
    try {
      await deleteCodeSnippet(snippetId);
      setSnippets((prev) => prev.filter((s) => s.id !== snippetId));
      setFeedback('Snippet deleted.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete snippet.');
    }
  };

  const handleLogAttempt = async (payload: Parameters<typeof logCodingPracticeAttempt>[0]) => {
    const created = await logCodingPracticeAttempt(payload);
    setLogs((prev) => [created, ...prev]);
  };

  const handleDeleteLog = async (logId: string) => {
    setDeletingLogId(logId);
    setError(null);
    try {
      await deleteCodingPracticeLog(logId);
      setLogs((prev) => prev.filter((entry) => entry.id !== logId));
      setExpandedLogId((prev) => (prev === logId ? null : prev));
      setConfirmDeleteLogId((prev) => (prev === logId ? null : prev));
      setFeedback('Submission removed from history.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete submission.');
    } finally {
      setDeletingLogId(null);
    }
  };

  return (
    <DashboardShell title="Programming Hub">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              Programming Hub
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Study structured language guides, solve practice problems, get AI hints, and save reusable code snippets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadHub()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Topics Completed</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : `${stats.completedTopics}/${stats.totalTopics}`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading...' : `${stats.topicCompletionPct}% overall`}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Problems Solved</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : `${stats.solvedProblems}/${stats.totalProblems}`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading...' : `${stats.attemptedProblems} attempted`}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Success Rate</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : `${stats.solveRatePct}%`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading...' : `${stats.totalAttempts} total runs`}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Snippets</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : snippets.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading...' : `${languages.length} languages`}
            </p>
          </div>
        </div>

        {/* Per-Language Progress Strip */}
        {!loading && languageProgress.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Progress by Language {selectedLanguageId !== 'all' ? '(filtered)' : '(click to filter)'}
              </p>
              {selectedLanguageId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedLanguageId('all')}
                  className="text-xs font-medium text-slate-700 hover:underline dark:text-slate-300"
                >
                  Show all languages
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {languageProgress.map((item) => (
                <button
                  key={item.languageId}
                  type="button"
                  onClick={() =>
                    setSelectedLanguageId((prev) =>
                      prev === item.languageId ? 'all' : item.languageId
                    )
                  }
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    selectedLanguageId === item.languageId
                      ? 'border-slate-950 bg-slate-50 dark:border-white dark:bg-slate-800/70'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-950 dark:text-white">
                      {item.languageName}
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                      {item.overallPct}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-slate-900 transition-all dark:bg-emerald-400"
                      style={{ width: `${item.overallPct}%` }}
                    />
                  </div>
                  <div className="mt-2.5 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-between">
                      <span>Topics</span>
                      <span className="font-mono tabular-nums">
                        {item.completedTopics}/{item.totalTopics} ({item.topicsPct}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Problems</span>
                      <span className="font-mono tabular-nums">
                        {item.solvedProblems}/{item.totalProblems} ({item.problemsPct}%)
                      </span>
                    </div>
                    {item.notesCount > 0 && (
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span>Study notes</span>
                        <span className="font-mono tabular-nums">{item.notesCount}</span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <AlertBanner variant="error">{error}</AlertBanner>}
        {feedback && <AlertBanner variant="success">{feedback}</AlertBanner>}

        {/* Section Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'topics', label: 'Learning Topics', icon: BookOpen },
              { id: 'practice', label: 'Practice Problems', icon: Terminal },
              { id: 'snippets', label: `Snippets (${snippets.length})`, icon: Code2 },
              { id: 'history', label: `History (${logs.length})`, icon: History },
            ] as Array<{ id: HubTab; label: string; icon: typeof BookOpen }>
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'border-slate-950 text-slate-950 dark:border-white dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-72 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : activeTab === 'topics' ? (
          <LearningTopicsTab
            languages={languages}
            topics={topics}
            progress={topicProgress}
            selectedLanguageId={selectedLanguageId}
            onSelectLanguage={setSelectedLanguageId}
            onToggleComplete={handleToggleTopic}
            onSaveNotes={handleSaveTopicNotes}
            onSaveExampleSnippet={async (p) => {
              await handleSaveSnippet({
                title: p.title,
                description: p.description,
                code: p.code,
                catalog_language_id: p.catalogLanguageId,
                topic_id: p.topicId,
                tagsRaw: 'topic-example',
              });
            }}
          />
        ) : activeTab === 'practice' ? (
          <PracticeProblemsTab
            languages={languages}
            problems={problems}
            logs={logs}
            accessToken={session?.access_token ?? null}
            selectedLanguageId={selectedLanguageId}
            onSelectLanguage={setSelectedLanguageId}
            onSubmitAttempt={handleLogAttempt}
            onSaveSnippet={async (p) => {
              await handleSaveSnippet({
                title: p.title,
                description: p.description,
                code: p.code,
                catalog_language_id: p.catalogLanguageId,
                tagsRaw: 'practice-solution',
              });
            }}
          />
        ) : activeTab === 'snippets' ? (
          <SnippetsTab
            languages={languages}
            snippets={snippets}
            onCreateSnippet={handleSaveSnippet}
            onDeleteSnippet={handleDeleteSnippet}
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={historySearchQuery}
                    onChange={(e) => setHistorySearchQuery(e.target.value)}
                    placeholder="Search problem or notes..."
                    aria-label="Search submission history"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
                  />
                </div>

                <select
                  value={selectedLanguageId}
                  onChange={(e) => setSelectedLanguageId(e.target.value)}
                  aria-label="Filter history by language"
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
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value as CodingPracticeStatus | 'all')}
                  aria-label="Filter history by status"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="solved">Solved</option>
                  <option value="attempted">Attempted</option>
                  <option value="needs_review">Needs Review</option>
                </select>

                <select
                  value={historyDifficultyFilter}
                  onChange={(e) =>
                    setHistoryDifficultyFilter(e.target.value as ProgrammingDifficulty | 'all')
                  }
                  aria-label="Filter history by difficulty"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">All Difficulties</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Showing {filteredHistoryLogs.length} of {logs.length} submissions
                </span>
                {hasHistoryFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLanguageId('all');
                      setHistoryStatusFilter('all');
                      setHistoryDifficultyFilter('all');
                      setHistorySearchQuery('');
                    }}
                    className="font-medium text-slate-700 hover:underline dark:text-slate-300"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {filteredHistoryLogs.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {logs.length === 0
                    ? 'No practice attempts logged yet. Solve or attempt a problem to start tracking history.'
                    : 'No submissions match your current filters.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Problem</th>
                        <th className="px-4 py-3 font-medium">Language</th>
                        <th className="px-4 py-3 font-medium">Difficulty</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Tests</th>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredHistoryLogs.map((entry) => {
                        const lang = langMap.get(entry.language_id);
                        const expanded = expandedLogId === entry.id;
                        return (
                          <Fragment key={entry.id}>
                            <tr>
                              <td className="px-4 py-3 font-medium text-slate-950 dark:text-white">
                                {entry.problem_title}
                              </td>
                              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                {lang?.name ?? '—'}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded px-2 py-0.5 text-xs font-medium ${getDifficultyBadgeStyle(entry.difficulty)}`}
                                >
                                  {getDifficultyLabel(entry.difficulty)}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${
                                    entry.status === 'solved'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                  }`}
                                >
                                  {entry.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                                {entry.total_tests > 0
                                  ? `${entry.passed_tests}/${entry.total_tests}`
                                  : '—'}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                {new Date(entry.practiced_at).toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {(entry.submitted_code || entry.notes) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedLogId((prev) =>
                                          prev === entry.id ? null : entry.id
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                    >
                                      {expanded ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      )}
                                      {expanded ? 'Hide' : 'View'}
                                    </button>
                                  )}
                                  {confirmDeleteLogId === entry.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLogId(null)}
                                        className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={deletingLogId === entry.id}
                                        onClick={() => void handleDeleteLog(entry.id)}
                                        className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                      >
                                        {deletingLogId === entry.id ? 'Deleting...' : 'Delete'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteLogId(entry.id)}
                                      aria-label={`Delete submission for ${entry.problem_title}`}
                                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {expanded && (
                              <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                                <td colSpan={7} className="px-4 py-4">
                                  <div className="space-y-3">
                                    {entry.notes && (
                                      <p className="text-xs text-slate-700 dark:text-slate-300">
                                        <span className="font-semibold">Notes:</span> {entry.notes}
                                      </p>
                                    )}
                                    {entry.submitted_code && (
                                      <div className="space-y-2">
                                        <div className="flex justify-end">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleSaveSnippet({
                                                title: `${entry.problem_title} (${entry.status})`,
                                                description: `Saved from practice history on ${new Date(entry.practiced_at).toLocaleDateString()}`,
                                                code: entry.submitted_code ?? '',
                                                catalog_language_id: entry.language_id,
                                                tagsRaw: 'practice-history',
                                              }).catch(() => undefined)
                                            }
                                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                          >
                                            <BookmarkPlus className="h-3.5 w-3.5" />
                                            Save to Snippets
                                          </button>
                                        </div>
                                        <SyntaxCodeBlock
                                          code={entry.submitted_code}
                                          languageSlug={lang?.slug ?? 'javascript'}
                                          title={`${entry.problem_title} — Submitted Code`}
                                          maxHeightClass="max-h-72"
                                        />
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
