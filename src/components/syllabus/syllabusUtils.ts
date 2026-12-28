import type {
  SyllabusTopicDifficulty,
  SyllabusTopicRow,
  SyllabusTopicStatus,
} from '../../types/database';

export interface DifficultyMeta {
  value: SyllabusTopicDifficulty;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export interface TopicStatusMeta {
  value: SyllabusTopicStatus;
  label: string;
  badgeClass: string;
  barClass: string;
  dotClass: string;
}

export const DIFFICULTY_OPTIONS: DifficultyMeta[] = [
  {
    value: 'easy',
    label: 'Easy',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
  {
    value: 'medium',
    label: 'Medium',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    value: 'hard',
    label: 'Hard',
    badgeClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300',
    dotClass: 'bg-red-600 dark:bg-red-400',
  },
];

export const TOPIC_STATUS_OPTIONS: TopicStatusMeta[] = [
  {
    value: 'not_started',
    label: 'Not Started',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    barClass: 'bg-slate-300 dark:bg-slate-700',
    dotClass: 'bg-slate-400 dark:bg-slate-500',
  },
  {
    value: 'in_progress',
    label: 'In Progress',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    barClass: 'bg-blue-600 dark:bg-blue-500',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    value: 'revised',
    label: 'Revised',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    value: 'mastered',
    label: 'Mastered',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
];

export function getDifficultyMeta(difficulty: SyllabusTopicDifficulty): DifficultyMeta {
  return DIFFICULTY_OPTIONS.find((item) => item.value === difficulty) ?? DIFFICULTY_OPTIONS[1];
}

export function getTopicStatusMeta(status: SyllabusTopicStatus): TopicStatusMeta {
  return (
    TOPIC_STATUS_OPTIONS.find((item) => item.value === status) ?? TOPIC_STATUS_OPTIONS[0]
  );
}

export function formatEstimatedMinutes(minutes: number | null): string {
  if (!minutes || minutes <= 0) return '—';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

export interface SyllabusTopicNode {
  topic: SyllabusTopicRow;
  children: SyllabusTopicNode[];
  depth: number;
}

export function compareTopics(a: SyllabusTopicRow, b: SyllabusTopicRow): number {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  const timeDiff =
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  if (timeDiff !== 0) return timeDiff;
  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
}

export function buildSyllabusTree(topics: SyllabusTopicRow[]): SyllabusTopicNode[] {
  const byId = new Map<string, SyllabusTopicRow>();
  const childrenMap = new Map<string | null, SyllabusTopicRow[]>();

  for (const topic of topics) {
    byId.set(topic.id, topic);
  }

  for (const topic of topics) {
    // If parent isn't in the current filtered set, surface topic as a root node.
    const parentKey =
      topic.parent_topic_id && byId.has(topic.parent_topic_id)
        ? topic.parent_topic_id
        : null;
    const list = childrenMap.get(parentKey);
    if (list) list.push(topic);
    else childrenMap.set(parentKey, [topic]);
  }

  for (const list of childrenMap.values()) {
    list.sort(compareTopics);
  }

  const visited = new Set<string>();

  const buildNodes = (parentId: string | null, depth: number): SyllabusTopicNode[] => {
    const raw = childrenMap.get(parentId) ?? [];
    const nodes: SyllabusTopicNode[] = [];
    for (const topic of raw) {
      if (visited.has(topic.id)) continue;
      visited.add(topic.id);
      nodes.push({
        topic,
        depth,
        children: buildNodes(topic.id, depth + 1),
      });
    }
    return nodes;
  };

  return buildNodes(null, 0);
}

/**
 * Returns the set of topic IDs that cannot be chosen as parent of `topicId`
 * (the topic itself plus all descendants) to prevent circular references.
 */
export function getInvalidParentIds(
  topics: SyllabusTopicRow[],
  topicId: string | null,
): Set<string> {
  const invalid = new Set<string>();
  if (!topicId) return invalid;

  invalid.add(topicId);
  const childrenByParent = new Map<string, string[]>();
  for (const t of topics) {
    if (!t.parent_topic_id) continue;
    const list = childrenByParent.get(t.parent_topic_id);
    if (list) list.push(t.id);
    else childrenByParent.set(t.parent_topic_id, [t.id]);
  }

  const stack = [topicId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const kids = childrenByParent.get(current) ?? [];
    for (const kid of kids) {
      if (!invalid.has(kid)) {
        invalid.add(kid);
        stack.push(kid);
      }
    }
  }

  return invalid;
}

export interface SyllabusProgressStats {
  total: number;
  notStarted: number;
  inProgress: number;
  revised: number;
  mastered: number;
  completionPercent: number;
  totalMinutes: number;
}

export function computeSyllabusProgress(
  topics: SyllabusTopicRow[],
): SyllabusProgressStats {
  let notStarted = 0;
  let inProgress = 0;
  let revised = 0;
  let mastered = 0;
  let totalMinutes = 0;

  for (const topic of topics) {
    if (topic.status === 'not_started') notStarted += 1;
    else if (topic.status === 'in_progress') inProgress += 1;
    else if (topic.status === 'revised') revised += 1;
    else if (topic.status === 'mastered') mastered += 1;

    if (topic.estimated_minutes && topic.estimated_minutes > 0) {
      totalMinutes += topic.estimated_minutes;
    }
  }

  const total = topics.length;
  // Real completion counts topics marked Revised or Mastered out of total topics
  const completionPercent =
    total === 0 ? 0 : Math.round(((revised + mastered) / total) * 100);

  return {
    total,
    notStarted,
    inProgress,
    revised,
    mastered,
    completionPercent,
    totalMinutes,
  };
}
