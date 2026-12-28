import { useMemo, useState } from 'react';
import { BookOpen, Link2, Loader2, Unlink } from 'lucide-react';
import type { ExamRow, SubjectRow, SyllabusTopicRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  compareTopics,
  getDifficultyMeta,
  getTopicStatusMeta,
} from './syllabusUtils';

interface ExamTopicSelectorProps {
  exam: ExamRow;
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  linkedTopicIds: string[];
  busy: boolean;
  onLinkTopics: (examId: string, topicIds: string[]) => Promise<void>;
  onUnlinkTopic: (examId: string, topicId: string) => Promise<void>;
}

export function ExamTopicSelector({
  exam,
  subjects,
  topics,
  linkedTopicIds,
  busy,
  onLinkTopics,
  onUnlinkTopic,
}: ExamTopicSelectorProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const linkedSet = useMemo(() => new Set(linkedTopicIds), [linkedTopicIds]);

  const linkedTopicsBySubject = useMemo(() => {
    const grouped = new Map<string, SyllabusTopicRow[]>();
    for (const topic of topics) {
      if (!linkedSet.has(topic.id)) continue;
      const list = grouped.get(topic.subject_id);
      if (list) list.push(topic);
      else grouped.set(topic.subject_id, [topic]);
    }
    for (const list of grouped.values()) {
      list.sort(compareTopics);
    }
    return Array.from(grouped.entries()).map(([subjectId, subjectTopics]) => ({
      subject: subjectMap.get(subjectId),
      subjectId,
      topics: subjectTopics,
    }));
  }, [topics, linkedSet, subjectMap]);

  const availableTopics = useMemo(() => {
    if (!exam.subject_id) return [];
    return topics
      .filter((t) => t.subject_id === exam.subject_id && !linkedSet.has(t.id))
      .sort(compareTopics);
  }, [topics, exam.subject_id, linkedSet]);

  const toggleCandidate = (topicId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const handleLinkSelected = async () => {
    if (selectedIds.size === 0) return;
    setActionError(null);
    try {
      await onLinkTopics(exam.id, Array.from(selectedIds));
      setSelectedIds(new Set());
      setPickerOpen(false);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Could not link selected syllabus topics.',
      );
    }
  };

  const handleUnlink = async (topicId: string) => {
    setActionError(null);
    try {
      await onUnlinkTopic(exam.id, topicId);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Could not remove the syllabus topic link.',
      );
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Linked syllabus topics
          <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums dark:text-slate-400">
            ({linkedTopicIds.length})
          </span>
        </h3>

        {exam.subject_id && availableTopics.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPickerOpen((prev) => !prev);
              setSelectedIds(new Set());
              setActionError(null);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            {pickerOpen ? 'Hide picker' : 'Link topics'}
          </button>
        )}
      </div>

      {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}

      {!exam.subject_id ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
          Assign a subject to this exam (via Edit) before linking syllabus topics. Syllabus topics
          must belong to the same subject as the exam.
        </p>
      ) : (
        <>
          {/* Linked topics list grouped by subject */}
          {linkedTopicsBySubject.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
              {availableTopics.length === 0
                ? 'No syllabus topics exist for this subject yet. Add topics in the Syllabus Topics tab to link them here.'
                : 'No syllabus topics are linked to this exam yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {linkedTopicsBySubject.map(({ subjectId, subject, topics: subjectTopics }) => (
                <div
                  key={subjectId}
                  className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <span
                      className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                      style={{ backgroundColor: subject?.color ?? '#64748B' }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{subject?.name ?? 'Subject'}</span>
                  </div>
                  <ul className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {subjectTopics.map((topic) => {
                      const statusMeta = getTopicStatusMeta(topic.status);
                      const diffMeta = getDifficultyMeta(topic.difficulty);
                      return (
                        <li
                          key={topic.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {topic.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                              <span
                                className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${diffMeta.badgeClass}`}
                              >
                                {diffMeta.label}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUnlink(topic.id)}
                            aria-label={`Remove ${topic.title} from this exam`}
                            title="Unlink topic"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {/* Multi-select topic picker */}
          {pickerOpen && availableTopics.length > 0 && (
            <div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900/60 dark:bg-blue-950/20">
              <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                Select topics from this subject to link:
              </p>
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {availableTopics.map((topic) => {
                  const checked = selectedIds.has(topic.id);
                  const statusMeta = getTopicStatusMeta(topic.status);
                  return (
                    <label
                      key={topic.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-transparent bg-white px-2.5 py-1.5 text-xs hover:border-slate-200 dark:bg-slate-900 dark:hover:border-slate-700"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCandidate(topic.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {topic.title}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPickerOpen(false);
                    setSelectedIds(new Set());
                  }}
                  className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || selectedIds.size === 0}
                  onClick={() => void handleLinkSelected()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Link selected ({selectedIds.size})
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
