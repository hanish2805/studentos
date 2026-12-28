import { useEffect } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssignmentRow,
  AssignmentStatus,
  SubjectRow,
} from '../../types/database';
import {
  STATUS_OPTIONS,
  formatDueDateDisplay,
  formatTimestampDisplay,
  getDeadlineInfo,
  getPriorityMeta,
  getStatusMeta,
  isAssignmentOverdue,
} from './assignmentUtils';

interface AssignmentDetailModalProps {
  assignment: AssignmentRow | null;
  subject?: SubjectRow;
  busy?: boolean;
  onClose: () => void;
  onEdit: (assignment: AssignmentRow) => void;
  onDelete: (assignment: AssignmentRow) => void;
  onStatusChange: (assignment: AssignmentRow, nextStatus: AssignmentStatus) => void;
}

export function AssignmentDetailModal({
  assignment,
  subject,
  busy = false,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}: AssignmentDetailModalProps) {
  useEffect(() => {
    if (!assignment) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [assignment, onClose]);

  if (!assignment) return null;

  const priorityMeta = getPriorityMeta(assignment.priority);
  const statusMeta = getStatusMeta(assignment.status);
  const deadline = getDeadlineInfo(assignment);
  const overdue = isAssignmentOverdue(assignment);
  const isCompleted = assignment.status === 'completed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assignment-detail-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                {priorityMeta.label} priority
              </span>
              {overdue && (
                <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Overdue
                </span>
              )}
            </div>

            <h2
              id="assignment-detail-title"
              className={`break-words text-lg font-semibold leading-snug text-slate-950 dark:text-white ${
                isCompleted ? 'line-through opacity-75' : ''
              }`}
            >
              {assignment.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment details"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Metadata grid */}
          <dl className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Subject</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                {subject ? (
                  <>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                      style={{ backgroundColor: subject.color ?? '#64748B' }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {subject.subject_code ? `${subject.subject_code} · ${subject.name}` : subject.name}
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    No subject linked
                  </span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Due date</dt>
              <dd className="mt-1 space-y-0.5">
                <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{formatDueDateDisplay(assignment.due_date)}</span>
                </div>
                <p className={`text-xs font-medium ${deadline.textClass}`}>{deadline.label}</p>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Submission type
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{assignment.submission_type || 'Not specified'}</span>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Update status
              </dt>
              <dd className="mt-1">
                <select
                  value={assignment.status}
                  disabled={busy}
                  onChange={(e) =>
                    onStatusChange(assignment, e.target.value as AssignmentStatus)
                  }
                  aria-label="Update assignment status"
                  className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
          </dl>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Description
            </h3>
            {assignment.description ? (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {assignment.description}
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">
                No description added.
              </p>
            )}
          </div>

          {/* Timestamps */}
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Created {formatTimestampDisplay(assignment.created_at)}
            </span>
            <span>Updated {formatTimestampDisplay(assignment.updated_at)}</span>
            {assignment.completed_at && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Completed {formatTimestampDisplay(assignment.completed_at)}
              </span>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(assignment)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onStatusChange(assignment, isCompleted ? 'pending' : 'completed')
              }
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isCompleted ? 'Mark pending' : 'Mark completed'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onClose();
                onEdit(assignment);
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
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
