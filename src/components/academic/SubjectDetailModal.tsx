import { useEffect } from 'react';
import { Archive, ArchiveRestore, Pencil, Trash2, X } from 'lucide-react';
import type { AcademicGroupRow, SubjectRow } from '../../types/database';
import { getGroupTypeLabel } from './constants';

interface SubjectDetailModalProps {
  subject: SubjectRow | null;
  group: AcademicGroupRow | undefined;
  onClose: () => void;
  onEdit: (subject: SubjectRow) => void;
  onToggleArchive: (subject: SubjectRow) => void;
  onDelete: (subject: SubjectRow) => void;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function SubjectDetailModal({
  subject,
  group,
  onClose,
  onEdit,
  onToggleArchive,
  onDelete,
}: SubjectDetailModalProps) {
  useEffect(() => {
    if (!subject) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [subject, onClose]);

  if (!subject) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-detail-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10 dark:border-white/10"
                style={{ backgroundColor: subject.color || '#64748B' }}
                aria-hidden="true"
              />
              <h2
                id="subject-detail-title"
                className="truncate text-lg font-semibold text-slate-950 dark:text-white"
              >
                {subject.name}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subject.subject_code && (
                <span className="font-mono">{subject.subject_code}</span>
              )}
              {subject.subject_code && ' · '}
              <span>{subject.is_archived ? 'Archived' : 'Active'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Academic group
            </dt>
            <dd className="mt-1 text-slate-900 dark:text-slate-100">
              {group ? (
                <>
                  {group.name}
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {getGroupTypeLabel(group.group_type)}
                    {group.academic_year ? ` · ${group.academic_year}` : ''}
                  </span>
                </>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">Ungrouped</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Instructor
            </dt>
            <dd className="mt-1 text-slate-900 dark:text-slate-100">
              {subject.instructor_name || (
                <span className="text-slate-500 dark:text-slate-400">Not specified</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Created</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
              {formatDate(subject.created_at)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Last updated
            </dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
              {formatDate(subject.updated_at)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Description</p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {subject.description || 'No description added yet.'}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(subject);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onToggleArchive(subject);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {subject.is_archived ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archive
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(subject);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
