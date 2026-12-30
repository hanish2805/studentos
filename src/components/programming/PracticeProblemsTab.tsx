import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Lightbulb,
  Play,
  Search,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { CodeEditor } from './CodeEditor';
import {
  filterProblems,
  getDifficultyBadgeStyle,
  getDifficultyLabel,
  parseProblemExamples,
  parseStringList,
  parseTestCases,
} from './programmingUtils';
import { runJavaScriptInSandbox, type SandboxRunSummary } from './sandboxRunner';
import { askProgrammingHelp, type ProgrammingHelpMode } from '../../services/aiService';
import type {
  CodingPracticeLogRow,
  CodingPracticeStatus,
  ProgrammingCatalogLanguageRow,
  ProgrammingDifficulty,
  ProgrammingProblemRow,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';

interface PracticeProblemsTabProps {
  languages: ProgrammingCatalogLanguageRow[];
  problems: ProgrammingProblemRow[];
  logs: CodingPracticeLogRow[];
  accessToken: string | null;
  selectedLanguageId: string;
  onSelectLanguage: (languageId: string) => void;
  onSubmitAttempt: (payload: {
    language_id: string;
    problem_id: string;
    problem_title: string;
    difficulty: ProgrammingDifficulty;
    status: CodingPracticeStatus;
    submitted_code: string;
    passed_tests: number;
    total_tests: number;
  }) => Promise<void>;
  onSaveSnippet: (payload: {
    title: string;
    code: string;
    catalogLanguageId: string;
    description: string;
  }) => Promise<void>;
}

export function PracticeProblemsTab({
  languages,
  problems,
  logs,
  accessToken,
  selectedLanguageId,
  onSelectLanguage,
  onSubmitAttempt,
  onSaveSnippet,
}: PracticeProblemsTabProps) {
  const [difficultyFilter, setDifficultyFilter] = useState<ProgrammingDifficulty | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>(null);
  const [codeByProblem, setCodeByProblem] = useState<Record<string, string>>({});

  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingSnippet, setSavingSnippet] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showBuiltInHint, setShowBuiltInHint] = useState(false);
  const [aiLoadingMode, setAiLoadingMode] = useState<ProgrammingHelpMode | null>(null);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiReplyLabel, setAiReplyLabel] = useState<string>('AI Guidance');

  const langMap = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages]);

  const statusByProblem = useMemo(() => {
    const map = new Map<string, CodingPracticeStatus>();
    for (const log of logs) {
      if (!log.problem_id) continue;
      if (log.status === 'solved') {
        map.set(log.problem_id, 'solved');
      } else if (!map.has(log.problem_id)) {
        map.set(log.problem_id, log.status);
      }
    }
    return map;
  }, [logs]);

  const filtered = useMemo(
    () =>
      filterProblems(problems, {
        languageId: selectedLanguageId,
        difficulty: difficultyFilter,
        query: searchQuery,
      }),
    [problems, selectedLanguageId, difficultyFilter, searchQuery]
  );

  const activeProblem = filtered.find((p) => p.id === selectedProblemId) ?? filtered[0] ?? null;
  const activeLanguage = activeProblem ? langMap.get(activeProblem.language_id) : undefined;
  const isBrowserRunnable = Boolean(
    activeLanguage?.execution_mode === 'browser_js' && activeProblem?.function_name
  );

  const currentCode = activeProblem
    ? codeByProblem[activeProblem.id] ?? activeProblem.starter_code
    : '';

  useEffect(() => {
    setRunResult(null);
    setSubmitMessage(null);
    setError(null);
    setShowBuiltInHint(false);
    setAiReply(null);
  }, [activeProblem?.id]);

  const updateCode = (next: string) => {
    if (!activeProblem) return;
    setCodeByProblem((prev) => ({ ...prev, [activeProblem.id]: next }));
  };

  const handleRun = async (): Promise<SandboxRunSummary | null> => {
    if (!activeProblem || !activeProblem.function_name || !isBrowserRunnable) return null;
    setRunning(true);
    setError(null);
    setSubmitMessage(null);
    try {
      const testCases = parseTestCases(activeProblem.sample_test_cases);
      const summary = await runJavaScriptInSandbox(
        currentCode,
        activeProblem.function_name,
        testCases
      );
      setRunResult(summary);
      return summary;
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async (manualStatus?: CodingPracticeStatus) => {
    if (!activeProblem) return;
    setSubmitting(true);
    setError(null);
    setSubmitMessage(null);
    try {
      let passed = 0;
      let total = parseTestCases(activeProblem.sample_test_cases).length;
      let status: CodingPracticeStatus = manualStatus ?? 'attempted';

      if (isBrowserRunnable && !manualStatus) {
        const result = await handleRun();
        if (result) {
          passed = result.passedCount;
          total = result.totalCount;
          status =
            !result.fatalError && total > 0 && passed === total ? 'solved' : 'attempted';
        }
      }

      await onSubmitAttempt({
        language_id: activeProblem.language_id,
        problem_id: activeProblem.id,
        problem_title: activeProblem.title,
        difficulty: activeProblem.difficulty,
        status,
        submitted_code: currentCode,
        passed_tests: passed,
        total_tests: total,
      });

      setSubmitMessage(
        status === 'solved'
          ? `Recorded as Solved (${passed}/${total} sample tests passed).`
          : `Saved attempt to your practice history (${status.replace('_', ' ')}).`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit solution.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskAI = async (mode: ProgrammingHelpMode) => {
    if (!activeProblem || !activeLanguage) return;
    if (!accessToken) {
      setError('Please sign in again to use AI hints and explanations.');
      return;
    }
    setAiLoadingMode(mode);
    setError(null);
    try {
      const reply = await askProgrammingHelp(
        {
          mode,
          language: activeLanguage.name,
          problemTitle: activeProblem.title,
          problemDescription: activeProblem.description,
          code: currentCode,
        },
        accessToken
      );
      setAiReplyLabel(
        mode === 'hint' ? 'AI Hint' : mode === 'explain' ? 'AI Explanation' : 'AI Code Review'
      );
      setAiReply(reply);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setAiLoadingMode(null);
    }
  };

  const problemLogs = useMemo(
    () => (activeProblem ? logs.filter((l) => l.problem_id === activeProblem.id).slice(0, 5) : []),
    [logs, activeProblem]
  );

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search problems..."
            aria-label="Search problems"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
          />
        </div>

        <select
          value={selectedLanguageId}
          onChange={(e) => onSelectLanguage(e.target.value)}
          aria-label="Filter problems by language"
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
          aria-label="Filter problems by difficulty"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="all">All Difficulties</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No practice problems match your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Problem selector */}
          <div className="space-y-2 xl:col-span-3">
            {filtered.map((problem) => {
              const lang = langMap.get(problem.language_id);
              const active = activeProblem?.id === problem.id;
              const status = statusByProblem.get(problem.id);
              return (
                <button
                  key={problem.id}
                  type="button"
                  onClick={() => setSelectedProblemId(problem.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{problem.title}</p>
                    {status === 'solved' && (
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-emerald-400 dark:text-emerald-600' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        active
                          ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lang?.name ?? 'Language'}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        active ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950' : getDifficultyBadgeStyle(problem.difficulty)
                      }`}
                    >
                      {getDifficultyLabel(problem.difficulty)}
                    </span>
                    {status === 'attempted' && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                        Attempted
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Problem workspace */}
          {activeProblem && activeLanguage && (
            <div className="grid grid-cols-1 gap-6 xl:col-span-9 lg:grid-cols-2">
              {/* Description pane */}
              <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {activeLanguage.name}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {activeProblem.category}
                    </span>
                    <span className={`rounded px-2 py-0.5 font-medium ${getDifficultyBadgeStyle(activeProblem.difficulty)}`}>
                      {getDifficultyLabel(activeProblem.difficulty)}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                    {activeProblem.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeProblem.description}
                  </p>
                </div>

                {/* Examples */}
                {parseProblemExamples(activeProblem.examples).length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Examples
                    </h3>
                    {parseProblemExamples(activeProblem.examples).map((ex, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-950"
                      >
                        <p className="text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-950 dark:text-white">Input:</span>{' '}
                          {ex.input}
                        </p>
                        <p className="mt-1 text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-950 dark:text-white">Output:</span>{' '}
                          {ex.output}
                        </p>
                        {ex.explanation && (
                          <p className="mt-1.5 font-sans text-slate-500 dark:text-slate-400">
                            {ex.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Constraints */}
                {parseStringList(activeProblem.constraints).length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Constraints
                    </h3>
                    <ul className="list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      {parseStringList(activeProblem.constraints).map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Built-in hint */}
                {activeProblem.hint && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowBuiltInHint((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:underline dark:text-amber-400"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      {showBuiltInHint ? 'Hide quick hint' : 'Show quick hint'}
                    </button>
                    {showBuiltInHint && (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                        {activeProblem.hint}
                      </p>
                    )}
                  </div>
                )}

                {/* AI Help actions */}
                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Study Assistant
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(['hint', 'explain', 'review'] as ProgrammingHelpMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={aiLoadingMode !== null}
                        onClick={() => void handleAskAI(mode)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {aiLoadingMode === mode
                          ? 'Thinking...'
                          : mode === 'hint'
                            ? 'AI Hint'
                            : mode === 'explain'
                              ? 'Explain Approach'
                              : 'Review My Code'}
                      </button>
                    ))}
                  </div>
                  {aiReply && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-slate-200">
                      <p className="mb-1 font-semibold text-blue-900 dark:text-blue-200">
                        {aiReplyLabel}
                      </p>
                      {aiReply}
                    </div>
                  )}
                </div>

                {/* Recent attempts on this problem */}
                {problemLogs.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Your Recent Attempts
                    </h3>
                    <ul className="space-y-1.5">
                      {problemLogs.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-800"
                        >
                          <span className="font-medium capitalize text-slate-800 dark:text-slate-200">
                            {entry.status.replace('_', ' ')}
                            {entry.total_tests > 0 && ` · ${entry.passed_tests}/${entry.total_tests}`}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {new Date(entry.practiced_at).toLocaleDateString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Editor + test output pane */}
              <div className="space-y-4">
                <CodeEditor
                  value={currentCode}
                  onChange={updateCode}
                  languageSlug={activeLanguage.slug}
                  onReset={() => updateCode(activeProblem.starter_code)}
                />

                {!isBrowserRunnable && (
                  <AlertBanner variant="info">
                    Live in-browser execution is enabled for JavaScript only. For {activeLanguage.name}, use the editor, sample test cases, and AI Code Review, then log your attempt as Solved or Attempted.
                  </AlertBanner>
                )}

                {error && <AlertBanner variant="error">{error}</AlertBanner>}
                {submitMessage && <AlertBanner variant="success">{submitMessage}</AlertBanner>}

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {isBrowserRunnable ? (
                    <>
                      <button
                        type="button"
                        disabled={running || submitting}
                        onClick={() => void handleRun()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {running ? 'Running...' : 'Run Tests'}
                      </button>
                      <button
                        type="button"
                        disabled={running || submitting}
                        onClick={() => void handleSubmit()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {submitting ? 'Submitting...' : 'Submit Solution'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmit('attempted')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        Log Attempt
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmit('solved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Solved
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={savingSnippet}
                    onClick={async () => {
                      setSavingSnippet(true);
                      setError(null);
                      try {
                        await onSaveSnippet({
                          title: activeProblem.title,
                          code: currentCode,
                          catalogLanguageId: activeProblem.language_id,
                          description: `${activeLanguage.name} solution draft for ${activeProblem.title}`,
                        });
                      } catch (err: unknown) {
                        setError(err instanceof Error ? err.message : 'Unable to save snippet.');
                      } finally {
                        setSavingSnippet(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    {savingSnippet ? 'Saving...' : 'Save Snippet'}
                  </button>
                </div>

                {/* Test Results */}
                {runResult && (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Test Results
                      </h3>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                          !runResult.fatalError && runResult.passedCount === runResult.totalCount
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {runResult.passedCount}/{runResult.totalCount} Passed
                      </span>
                    </div>

                    {runResult.fatalError && (
                      <AlertBanner variant="error">{runResult.fatalError}</AlertBanner>
                    )}

                    {runResult.results.map((tc) => (
                      <div
                        key={tc.id}
                        className={`rounded-lg border p-3 text-xs ${
                          tc.passed
                            ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                            : 'border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          {tc.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                          )}
                          <span>{tc.label}</span>
                        </div>
                        <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          <p>Input: {tc.inputDisplay}</p>
                          <p>Expected: {tc.expectedDisplay}</p>
                          <p>Actual: {tc.error ? tc.error : tc.actualDisplay}</p>
                        </div>
                      </div>
                    ))}

                    {runResult.logs.length > 0 && (
                      <div className="rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                        <p className="mb-1 text-slate-400">Console Output:</p>
                        {runResult.logs.map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
