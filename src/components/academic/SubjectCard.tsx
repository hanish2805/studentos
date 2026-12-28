import { Archive, ArchiveRestore, Eye, Pencil, Trash2 } from 'lucide-react';
import type { AcademicGroupRow, SubjectRow } from '../../types/database';
import { getGroupTypeLabel } from './constants';

interface SubjectCardProps {
  subject: SubjectRow;
  group: AcademicGroupRow | undefined;
  busy?: boolean;
  onView: (subject: SubjectRow) => void;
  onEdit: (subject: SubjectRow) => void;
  onToggleArchive: (subject: SubjectRow) => void;
  onDelete: (subject: SubjectRow) => void;
}

export function SubjectCard({
  subject,
  group,
  busy = false,
  onView,
  onEdit,
  onToggleArchive,
  onDelete,
}: SubjectCardProps) {
  const accentColor = subject.color || '#64748B';

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
      <div>
        {/* Title & color indicator */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onView(subject)}
            className="flex min-w-0 items-start gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
          >
            <span
              className="mt-1.5 h-3 w-3 shrink-0 rounded-sm border border-black/10 dark:border-white/10"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
            <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-950 hover:text-blue-700 dark:text-white dark:hover:text-blue-400">
              {subject.name}
            </h3>
          </button>

          <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {subject.is_archived ? 'Archived' : 'Active'}
          </span>
        </div>

        {/* Quiet metadata line */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {subject.subject_code && (
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {subject.subject_code}
            </span>
          )}
          {subject.subject_code && <span aria-hidden="true">·</span>}
          <span className="truncate">
            {group ? `${group.name} (${getGroupTypeLabel(group.group_type)})` : 'Ungrouped'}
          </span>
        </div>

        {/* Instructor & description */}
        <div className="mt-4 space-y-1.5 text-sm">
          <p className="truncate text-xs text-slate-600 dark:text-slate-300">
            <span className="text-slate-400 dark:text-slate-500">Instructor: </span>
            {subject.instructor_name || 'Not specified'}
          </p>
          {subject.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {subject.description}
            </p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => onView(subject)}
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Details
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(subject)}
            title="Edit subject"
            aria-label={`Edit ${subject.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleArchive(subject)}
            title={subject.is_archived ? 'Restore subject' : 'Archive subject'}
            aria-label={subject.is_archived ? `Restore ${subject.name}` : `Archive ${subject.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {subject.is_archived ? (
              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(subject)}
            title="Delete subject"
            aria-label={`Delete ${subject.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
