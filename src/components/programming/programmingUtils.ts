import type {
  CodeExampleItem,
  CodingPracticeLogRow,
  Json,
  ProblemExampleItem,
  ProblemTestCase,
  ProgrammingCatalogLanguageRow,
  ProgrammingDifficulty,
  ProgrammingProblemRow,
  ProgrammingTopicProgressRow,
  ProgrammingTopicRow,
  StepExplanationItem,
  TopicResourceItem,
} from '../../types/database';

export type CodeTokenType = 'plain' | 'keyword' | 'string' | 'comment' | 'number';

export interface CodeToken {
  type: CodeTokenType;
  value: string;
}

const KEYWORD_SETS: Record<string, ReadonlySet<string>> = {
  javascript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
    'switch', 'case', 'break', 'continue', 'new', 'class', 'extends', 'try', 'catch',
    'finally', 'throw', 'async', 'await', 'true', 'false', 'null', 'undefined', 'of', 'in',
    'typeof', 'instanceof', 'import', 'export', 'default', 'this',
  ]),
  python: new Set([
    'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or',
    'True', 'False', 'None', 'class', 'import', 'from', 'as', 'try', 'except', 'finally',
    'with', 'pass', 'break', 'continue', 'lambda', 'yield', 'list', 'dict', 'set', 'tuple',
    'int', 'str', 'bool', 'float',
  ]),
  java: new Set([
    'public', 'private', 'protected', 'class', 'interface', 'implements', 'extends',
    'static', 'final', 'void', 'return', 'if', 'else', 'for', 'while', 'new', 'null',
    'true', 'false', 'int', 'double', 'boolean', 'long', 'char', 'String', 'var', 'try',
    'catch', 'throw', 'this', 'import', 'package',
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'GROUP',
    'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'WITH', 'AS', 'AND', 'OR', 'NOT',
    'NULL', 'IS', 'TRUE', 'FALSE', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE',
    'OVER', 'PARTITION', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'DISTINCT', 'ROUND',
    'select', 'from', 'where', 'join', 'left', 'right', 'inner', 'on', 'group', 'by',
    'having', 'order', 'asc', 'desc', 'limit', 'with', 'as', 'and', 'or', 'not', 'null',
    'is', 'true', 'false', 'count', 'sum', 'avg', 'min', 'max', 'coalesce', 'over',
    'partition', 'case', 'when', 'then', 'else', 'end', 'distinct', 'round',
  ]),
};

/**
 * Pure, safe code tokenizer that emits React-renderable token spans
 * without ever constructing raw HTML strings.
 */
export function tokenizeCode(code: string, languageSlug: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const keywords = KEYWORD_SETS[languageSlug] ?? KEYWORD_SETS.javascript;
  const lineComment =
    languageSlug === 'python' ? '#' : languageSlug === 'sql' ? '--' : '//';
  let i = 0;
  const n = code.length;

  const pushToken = (type: CodeTokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < n) {
    // Line comment
    if (code.startsWith(lineComment, i)) {
      const end = code.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      pushToken('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Block comment (JS / Java / SQL)
    if (languageSlug !== 'python' && code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      pushToken('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // String literals
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\' && j + 1 < n) {
          j += 2;
          continue;
        }
        if (code[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      pushToken('string', code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[0-9._]/.test(code[j])) j += 1;
      pushToken('number', code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers / keywords
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[a-zA-Z0-9_]/.test(code[j])) j += 1;
      const word = code.slice(i, j);
      pushToken(keywords.has(word) ? 'keyword' : 'plain', word);
      i = j;
      continue;
    }

    pushToken('plain', ch);
    i += 1;
  }

  return tokens;
}

export function parseCodeExamples(raw: Json): CodeExampleItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, Json> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item) => ({
      title: typeof item.title === 'string' ? item.title : 'Example',
      code: typeof item.code === 'string' ? item.code : '',
      explanation: typeof item.explanation === 'string' ? item.explanation : '',
    }))
    .filter((item) => item.code.length > 0);
}

export function parseStepExplanations(raw: Json): StepExplanationItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, Json> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item, idx) => ({
      step: typeof item.step === 'number' ? item.step : idx + 1,
      title: typeof item.title === 'string' ? item.title : `Step ${idx + 1}`,
      explanation: typeof item.explanation === 'string' ? item.explanation : '',
    }))
    .filter((item) => item.explanation.length > 0);
}

export function parseProblemExamples(raw: Json): ProblemExampleItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, Json> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item) => ({
      input: typeof item.input === 'string' ? item.input : JSON.stringify(item.input ?? ''),
      output: typeof item.output === 'string' ? item.output : JSON.stringify(item.output ?? ''),
      explanation: typeof item.explanation === 'string' ? item.explanation : undefined,
    }));
}

export function parseStringList(raw: Json): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

export function parseTestCases(raw: Json): ProblemTestCase[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, Json> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item, idx) => ({
      id: typeof item.id === 'string' ? item.id : `tc-${idx + 1}`,
      label: typeof item.label === 'string' ? item.label : `Test Case ${idx + 1}`,
      input: Array.isArray(item.input) ? item.input : item.input !== undefined ? [item.input] : [],
      expectedOutput: item.expectedOutput ?? null,
    }));
}

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const trimmed = raw.trim();
    if (!trimmed || /\s/.test(trimmed)) return false;
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function parseTopicResources(raw: Json | undefined): TopicResourceItem[] {
  if (!Array.isArray(raw)) return [];
  const allowedTypes = new Set(['docs', 'guide', 'reference', 'video']);
  return raw
    .filter(
      (item): item is Record<string, Json> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    )
    .map((item): TopicResourceItem => {
      const rawType = typeof item.type === 'string' ? item.type.toLowerCase() : 'docs';
      return {
        title: typeof item.title === 'string' ? item.title.trim() : '',
        url: typeof item.url === 'string' ? item.url.trim() : '',
        type: (allowedTypes.has(rawType) ? rawType : 'docs') as TopicResourceItem['type'],
        description: typeof item.description === 'string' ? item.description.trim() : undefined,
      };
    })
    .filter((item) => item.title.length > 0 && isSafeHttpsUrl(item.url));
}

export interface LanguageProgressSummary {
  languageId: string;
  languageName: string;
  completedTopics: number;
  totalTopics: number;
  topicsPct: number;
  solvedProblems: number;
  totalProblems: number;
  problemsPct: number;
  notesCount: number;
  overallPct: number;
}

export function getTopicCatalogLanguageId(topic: ProgrammingTopicRow): string | null {
  return topic.catalog_language_id ?? null;
}

export function computeLanguageProgress(
  languages: ProgrammingCatalogLanguageRow[],
  topics: ProgrammingTopicRow[],
  progress: ProgrammingTopicProgressRow[],
  problems: ProgrammingProblemRow[],
  logs: CodingPracticeLogRow[]
): LanguageProgressSummary[] {
  const completedTopicIds = new Set(progress.filter((p) => p.is_completed).map((p) => p.topic_id));
  const notedTopicIds = new Set(
    progress.filter((p) => Boolean(p.notes && p.notes.trim().length > 0)).map((p) => p.topic_id)
  );
  const solvedProblemIds = new Set(
    logs.filter((l) => l.status === 'solved' && l.problem_id).map((l) => l.problem_id as string)
  );

  return languages.map((lang) => {
    const langTopics = topics.filter((t) => getTopicCatalogLanguageId(t) === lang.id);
    const langProblems = problems.filter((p) => p.language_id === lang.id);
    const completedTopics = langTopics.filter((t) => completedTopicIds.has(t.id)).length;
    const solvedProblems = langProblems.filter((p) => solvedProblemIds.has(p.id)).length;
    const notesCount = langTopics.filter((t) => notedTopicIds.has(t.id)).length;
    const topicsPct =
      langTopics.length > 0 ? Math.round((completedTopics / langTopics.length) * 100) : 0;
    const problemsPct =
      langProblems.length > 0 ? Math.round((solvedProblems / langProblems.length) * 100) : 0;
    const totalItems = langTopics.length + langProblems.length;
    const overallPct =
      totalItems > 0 ? Math.round(((completedTopics + solvedProblems) / totalItems) * 100) : 0;

    return {
      languageId: lang.id,
      languageName: lang.name,
      completedTopics,
      totalTopics: langTopics.length,
      topicsPct,
      solvedProblems,
      totalProblems: langProblems.length,
      problemsPct,
      notesCount,
      overallPct,
    };
  });
}

export function filterTopics(
  topics: ProgrammingTopicRow[],
  options: {
    languageId?: string;
    difficulty?: ProgrammingDifficulty | 'all';
    category?: string;
    query?: string;
  }
): ProgrammingTopicRow[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return topics.filter((topic) => {
    if (options.languageId && options.languageId !== 'all' && getTopicCatalogLanguageId(topic) !== options.languageId) {
      return false;
    }
    if (options.difficulty && options.difficulty !== 'all' && (topic.difficulty ?? '').toLowerCase() !== options.difficulty) {
      return false;
    }
    if (options.category && options.category !== 'all' && (topic.category ?? '') !== options.category) {
      return false;
    }
    if (q) {
      const hay = `${topic.title ?? ''} ${topic.description ?? ''} ${topic.category ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterProblems(
  problems: ProgrammingProblemRow[],
  options: {
    languageId?: string;
    difficulty?: ProgrammingDifficulty | 'all';
    query?: string;
  }
): ProgrammingProblemRow[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return problems.filter((problem) => {
    if (options.languageId && options.languageId !== 'all' && problem.language_id !== options.languageId) {
      return false;
    }
    if (options.difficulty && options.difficulty !== 'all' && problem.difficulty !== options.difficulty) {
      return false;
    }
    if (q) {
      const hay = `${problem.title} ${problem.description} ${problem.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeProgrammingStats(
  topics: ProgrammingTopicRow[],
  progress: ProgrammingTopicProgressRow[],
  problems: ProgrammingProblemRow[],
  logs: CodingPracticeLogRow[]
) {
  const completedTopicIds = new Set(progress.filter((p) => p.is_completed).map((p) => p.topic_id));
  const completedTopics = topics.filter((t) => completedTopicIds.has(t.id)).length;
  const totalTopics = topics.length;
  const topicCompletionPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  const solvedProblemIds = new Set(
    logs.filter((l) => l.status === 'solved' && l.problem_id).map((l) => l.problem_id as string)
  );
  const attemptedProblemIds = new Set(
    logs.filter((l) => l.problem_id).map((l) => l.problem_id as string)
  );

  const totalAttempts = logs.length;
  const solvedLogs = logs.filter((l) => l.status === 'solved').length;
  const solveRatePct = totalAttempts > 0 ? Math.round((solvedLogs / totalAttempts) * 100) : 0;

  return {
    totalTopics,
    completedTopics,
    topicCompletionPct,
    totalProblems: problems.length,
    solvedProblems: solvedProblemIds.size,
    attemptedProblems: attemptedProblemIds.size,
    totalAttempts,
    solveRatePct,
  };
}

export function getDifficultyBadgeStyle(
  difficulty: ProgrammingDifficulty | string | null | undefined
): string {
  const normalized = typeof difficulty === 'string' ? difficulty.trim().toLowerCase() : '';
  switch (normalized) {
    case 'beginner':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'intermediate':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
    case 'advanced':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function getDifficultyLabel(
  difficulty: ProgrammingDifficulty | string | null | undefined
): string {
  const normalized = typeof difficulty === 'string' ? difficulty.trim().toLowerCase() : '';
  if (!normalized) return 'Unspecified';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0 && t.length <= 32)
    )
  ).slice(0, 8);
}

export function isMissingProgrammingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const msg = String((error as { message?: string }).message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}
