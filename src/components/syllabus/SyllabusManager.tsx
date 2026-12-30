import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import type { SyllabusTopicInput } from '../../services/syllabusService';
import type {
  ExamSyllabusTopicRow,
  SubjectRow,
  SyllabusTopicDifficulty,
  SyllabusTopicRow,
  SyllabusTopicStatus,
} from '../../types/database';
import { ConfirmDeleteDialog } from '../academic/ConfirmDeleteDialog';
import { AlertBanner } from '../common/AlertBanner';
import { SyllabusProgress } from './SyllabusProgress';
import { SyllabusTopicModal } from './SyllabusTopicModal';
import { SyllabusTopicTree } from './SyllabusTopicTree';
import {
  DIFFICULTY_OPTIONS,
  TOPIC_STATUS_OPTIONS,
  buildSyllabusTree,
  computeSyllabusProgress,
} from './syllabusUtils';

const ALL_SUBJECTS = '__all__';

interface SyllabusManagerProps {
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  links: ExamSyllabusTopicRow[];
  busyId: string | null;
  onCreateTopic: (input: SyllabusTopicInput) => Promise<void>;
  onUpdateTopic: (topicId: string, input: SyllabusTopicInput) => Promise<void>;
  onUpdateStatus: (topicId: string, status: SyllabusTopicStatus) => Promise<void>;
  onReorderTopics: (updates: Array<{ id: string; sort_order: number }>) => Promise<void>;
  onDeleteTopic: (topic: SyllabusTopicRow) => Promise<void>;
}

export function SyllabusManager({
  subjects,
  topics,
  links,
  busyId,
  onCreateTopic,
  onUpdateTopic,
  onUpdateStatus,
  onReorderTopics,
  onDeleteTopic,
}: SyllabusManagerProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>(ALL_SUBJECTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<SyllabusTopicDifficulty | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<SyllabusTopicStatus | 'all'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<SyllabusTopicRow | null>(null);
  const [defaultSubjectId, setDefaultSubjectId] = useState<string | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<SyllabusTopicRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Auto-expand newly loaded parent topics the first time they appear
  useEffect(() => {
    setExpandedIds((prev) => {
      if (prev.size > 0) return prev;
      const parents = new Set<string>();
      for (const t of topics) {
        if (t.parent_topic_id) parents.add(t.parent_topic_id);
      }
      return parents;
    });
  }, [topics]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const linkedExamCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const link of links) {
      map.set(link.topic_id, (map.get(link.topic_id) ?? 0) + 1);
    }
    return map;
  }, [links]);

  const topicsInSelectedSubject = useMemo(() => {
    if (subjectFilter === ALL_SUBJECTS) return topics;
    return topics.filter((t) => t.subject_id === subjectFilter);
  }, [topics, subjectFilter]);

  const progressStats = useMemo(
    () => computeSyllabusProgress(topicsInSelectedSubject),
    [topicsInSelectedSubject],
  );

  const filteredTopics = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return topicsInSelectedSubject.filter((topic) => {
      if (difficultyFilter !== 'all' && topic.difficulty !== difficultyFilter) return false;
      if (statusFilter !== 'all' && topic.status !== statusFilter) return false;
      if (query) {
        const subject = subjectMap.get(topic.subject_id);
        const haystack = [
          topic.title,
          topic.description ?? '',
          subject?.name ?? '',
          subject?.subject_code ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [topicsInSelectedSubject, difficultyFilter, statusFilter, searchQuery, subjectMap]);

  const groupedTrees = useMemo(() => {
    const bySubject = new Map<string, SyllabusTopicRow[]>();
    for (const topic of filteredTopics) {
      const list = bySubject.get(topic.subject_id);
      if (list) list.push(topic);
      else bySubject.set(topic.subject_id, [topic]);
    }
    return Array.from(bySubject.entries())
      .map(([subjectId, subjectTopics]) => ({
        subjectId,
        subject: subjectMap.get(subjectId),
        topics: subjectTopics,
        tree: buildSyllabusTree(subjectTopics),
        stats: computeSyllabusProgress(subjectTopics),
      }))
      .sort((a, b) =>
        (a.subject?.name ?? '').localeCompare(b.subject?.name ?? '', undefined, {
          sensitivity: 'base',
        }),
      );
  }, [filteredTopics, subjectMap]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || difficultyFilter !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setDifficultyFilter('all');
    setStatusFilter('all');
  };

  const toggleExpand = (topicId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const expandAll = () => {
    const parents = new Set<string>();
    for (const t of filteredTopics) {
      if (t.parent_topic_id) parents.add(t.parent_topic_id);
    }
    setExpandedIds(parents);
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const openCreateTopic = (subjectId: string | null = null, parentTopicId: string | null = null) => {
    setEditingTopic(null);
    setDefaultSubjectId(
      subjectId ?? (subjectFilter !== ALL_SUBJECTS ? subjectFilter : null),
    );
    setDefaultParentId(parentTopicId);
    setModalOpen(true);
  };

  const handleSave = async (input: SyllabusTopicInput) => {
    if (editingTopic) {
      await onUpdateTopic(editingTopic.id, input);
    } else {
      await onCreateTopic(input);
      if (input.parent_topic_id) {
        setExpandedIds((prev) => new Set(prev).add(input.parent_topic_id!));
      }
    }
  };

  const handleReorderSiblings = async (
    siblings: SyllabusTopicRow[],
    fromIndex: number,
    toIndex: number,
  ) => {
    if (toIndex < 0 || toIndex >= siblings.length || fromIndex === toIndex) return;
    const reordered = [...siblings];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const updates = reordered.map((item, idx) => ({ id: item.id, sort_order: idx }));
    await onReorderTopics(updates);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteTopic(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedSubject = subjectFilter !== ALL_SUBJECTS ? subjectMap.get(subjectFilter) : undefined;

  return (
    <div className="space-y-5">
      {subjects.length === 0 && (
        <AlertBanner variant="info" title="No subjects found">
          Create your subjects in Academic Management first so you can organize syllabus topics and
          link them to exams.
        </AlertBanner>
      )}

      {/* Real Progress Summary */}
      <SyllabusProgress
        stats={progressStats}
        label={selectedSubject ? `${selectedSubject.name} syllabus progress` : 'Overall syllabus progress'}
      />

      {/* Toolbar */}
      <section
        aria-label="Filter syllabus topics"
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search syllabus topics or notes..."
            aria-label="Search syllabus topics"
            className="block h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter topics by subject"
            className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 sm:max-w-[180px]"
          >
            <option value={ALL_SUBJECTS}>All subjects</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.subject_code ? `${subject.subject_code} · ${subject.name}` : subject.name}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as SyllabusTopicDifficulty | 'all')}
            aria-label="Filter by difficulty"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">All difficulties</option>
            {DIFFICULTY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SyllabusTopicStatus | 'all')}
            aria-label="Filter by preparation status"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">All statuses</option>
            {TOPIC_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          {filteredTopics.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={expandAll}
                className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                Collapse
              </button>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="whitespace-nowrap px-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Clear filters
            </button>
          )}

          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => openCreateTopic(null, null)}
            className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add topic
          </button>
        </div>
      </section>

      {/* Topic Trees Grouped by Subject */}
      {groupedTrees.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
            {hasActiveFilters ? 'No matching syllabus topics' : 'No syllabus topics yet'}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {hasActiveFilters
              ? 'Try adjusting your search query, difficulty, or status filters.'
              : 'Break each subject down into topics and subtopics to track your preparation progress and link them directly to exams.'}
          </p>
          <div className="mt-6">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                disabled={subjects.length === 0}
                onClick={() => openCreateTopic(null, null)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add topic
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {groupedTrees.map(({ subjectId, subject, tree, stats }) => (
            <section
              key={subjectId}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                    style={{ backgroundColor: subject?.color ?? '#64748B' }}
                    aria-hidden="true"
                  />
                  <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                    {subject?.subject_code
                      ? `${subject.subject_code} · ${subject.name}`
                      : subject?.name ?? 'Subject'}
                  </h3>
                  <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {stats.completionPercent}% ready ({stats.revised + stats.mastered}/{stats.total})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateTopic(subjectId, null)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add topic
                </button>
              </div>

              <SyllabusTopicTree
                nodes={tree}
                expandedIds={expandedIds}
                busyId={busyId}
                linkedExamCounts={linkedExamCounts}
                onToggleExpand={toggleExpand}
                onStatusChange={(topic, status) => void onUpdateStatus(topic.id, status)}
                onReorderSiblings={(siblings, from, to) =>
                  void handleReorderSiblings(siblings, from, to)
                }
                onAddSubtopic={(parent) => openCreateTopic(parent.subject_id, parent.id)}
                onEdit={(topic) => {
                  setEditingTopic(topic);
                  setDefaultSubjectId(topic.subject_id);
                  setDefaultParentId(topic.parent_topic_id);
                  setModalOpen(true);
                }}
                onDelete={setDeleteTarget}
              />
            </section>
          ))}
        </div>
      )}

      {/* Create / Edit Topic Modal */}
      <SyllabusTopicModal
        open={modalOpen}
        editingTopic={editingTopic}
        subjects={subjects}
        allTopics={topics}
        defaultSubjectId={defaultSubjectId}
        defaultParentId={defaultParentId}
        onSave={handleSave}
        onClose={() => {
          setModalOpen(false);
          setEditingTopic(null);
          setDefaultSubjectId(null);
          setDefaultParentId(null);
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        title="Delete this syllabus topic?"
        description="This action cannot be undone. Any subtopics beneath this topic will become top-level topics under the same subject, and any links connecting this topic to exams will be removed."
        confirmLabel="Delete topic"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
