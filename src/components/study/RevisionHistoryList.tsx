import { useMemo, useState } from 'react';
import { History, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  SubjectRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';
import { formatStudyDateTime } from './studyUtils';

interface RevisionHistoryListProps {
  revisions: TopicRevisionHistoryRow[];
  subjects: SubjectRow[];
  subjectMap: Map<string, SubjectRow>;
  topicMap: Map<string, SyllabusTopicRow>;
  onAdd: () => void;
  onEdit: (revision: TopicRevisionHistoryRow) => void;
  onDelete: (revision: TopicRevisionHistoryRow) => void;
}

export function RevisionHistoryList({
  revisions,
  subjects,
  subjectMap,
  topicMap,
  onAdd,
  onEdit,
  onDelete,
}: RevisionHistoryListProps) {
  const [subjectFilter, setSubjectFilter] = useState('all');

  const filtered = useMemo(() => {
    const list =
      subjectFilter === 'all'
        ? revisions
        : revisions.filter((item) => item.subject_id === subjectFilter);
    return [...list].sort((a, b) => {
      const timeDiff = new Date(b.revised_at).getTime() - new Date(a.revised_at).getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.revision_number - a.revision_number;
    });
  }, [revisions, subjectFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <select
            aria-label="Filter revisions by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="all">All subjects</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
                {subject.is_archived ? ' (Archived)' : ''}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {filtered.length} {filtered.length === 1 ? 'revision' : 'revisions'}
          </span>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Revision
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <History className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-100">
            {revisions.length === 0 ? 'No revisions logged yet' : 'No revisions for this subject'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            Keep track of every topic revision pass to strengthen recall ahead of exams.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Log your first revision
          </button>
        </div>
      ) : (
        <ol className="relative space-y-3 border-l border-slate-200 pl-5 dark:border-slate-800 ml-2">
          {filtered.map((revision) => {
            const subject = subjectMap.get(revision.subject_id);
            const topic = topicMap.get(revision.topic_id);
            return (
              <li
                key={revision.id}
                className="relative rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <span
                  className="absolute -left-[27px] top-5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-950"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                        #{revision.revision_number}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {subject && (
                          <span
                            className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: subject.color ?? '#64748B' }}
                            aria-hidden="true"
                          />
                        )}
                        {subject?.name ?? 'Unknown subject'}
                      </span>
                      <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        · {formatStudyDateTime(revision.revised_at)}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-950 dark:text-white">
                      {topic?.title ?? 'Syllabus topic'}
                    </p>

                    {revision.revision_notes && (
                      <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-wrap dark:text-slate-300">
                        {revision.revision_notes}
                      </p>
                    )}
                  </div>

                  <div className="inline-flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(revision)}
                      aria-label={`Edit revision ${revision.revision_number}`}
                      title="Edit notes / date"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(revision)}
                      aria-label={`Delete revision ${revision.revision_number}`}
                      title="Delete revision"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
