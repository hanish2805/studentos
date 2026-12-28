import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  AssignmentRow,
  AssignmentStatus,
  SubjectRow,
} from '../../types/database';
import {
  STATUS_OPTIONS,
  getDeadlineInfo,
  getPriorityMeta,
  isAssignmentOverdue,
} from './assignmentUtils';

interface AssignmentListViewProps {
  assignments: AssignmentRow[];
  subjectMap: Map<string, SubjectRow>;
  busyId: string | null;
  onView: (assignment: AssignmentRow) => void;
  onEdit: (assignment: AssignmentRow) => void;
  onStatusChange: (assignment: AssignmentRow, status: AssignmentStatus) => void;
  onDelete: (assignment: AssignmentRow) => void;
}

export function AssignmentListView({
  assignments,
  subjectMap,
  busyId,
  onView,
  onEdit,
  onStatusChange,
  onDelete,
}: AssignmentListViewProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const now = new Date();

  return (
    <div className="overflow-visible rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Desktop table header */}
      <div className="hidden grid-cols-[minmax(0,1fr)_160px_145px_100px_136px_44px] items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 lg:grid">
        <span>Assignment</span>
        <span>Subject</span>
        <span>Due date</span>
        <span>Priority</span>
        <span>Status</span>
        <span className="sr-only">Actions</span>
      </div>

      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {assignments.map((assignment) => {
          const subject = assignment.subject_id
            ? subjectMap.get(assignment.subject_id)
            : undefined;
          const priorityMeta = getPriorityMeta(assignment.priority);
          const deadline = getDeadlineInfo(assignment, now);
          const overdue = isAssignmentOverdue(assignment, now);
          const isCompleted = assignment.status === 'completed';
          const isBusy = busyId === assignment.id;
          const menuOpen = openMenuId === assignment.id;

          const exactDateLabel = assignment.due_date
            ? new Date(assignment.due_date).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year:
                  new Date(assignment.due_date).getFullYear() !== now.getFullYear()
                    ? 'numeric'
                    : undefined,
              })
            : null;

          return (
            <li
              key={assignment.id}
              className={`group relative transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                isBusy ? 'opacity-65' : ''
              }`}
            >
              <div className="flex flex-col gap-3 px-4 py-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_160px_145px_100px_136px_44px] lg:items-center lg:gap-3 lg:py-3">
                {/* Completion toggle + Title */}
                <div className="flex min-w-0 items-start gap-3 lg:items-center">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onStatusChange(assignment, isCompleted ? 'pending' : 'completed')
                    }
                    aria-label={
                      isCompleted
                        ? `Mark "${assignment.title}" as pending`
                        : `Mark "${assignment.title}" as completed`
                    }
                    title={isCompleted ? 'Mark as pending' : 'Mark as completed'}
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors lg:mt-0 ${
                      isCompleted
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
                        : overdue
                          ? 'border-red-400 text-transparent hover:border-red-600 hover:bg-red-50 dark:border-red-500 dark:hover:bg-red-950/40'
                          : 'border-slate-300 text-transparent hover:border-blue-600 hover:bg-blue-50 dark:border-slate-600 dark:hover:border-blue-400 dark:hover:bg-blue-950/40'
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={2.75} aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onView(assignment)}
                      className={`block max-w-full truncate text-left text-sm font-medium transition-colors hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:text-blue-400 ${
                        isCompleted
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {assignment.title}
                    </button>

                    {/* Mobile / tablet compact metadata line */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs lg:hidden">
                      {subject && (
                        <span className="inline-flex max-w-[180px] items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <span
                            className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: subject.color ?? '#64748B' }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{subject.subject_code || subject.name}</span>
                        </span>
                      )}

                      <span className={`inline-flex items-center gap-1 font-medium ${deadline.textClass}`}>
                        {overdue && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                        <span>{deadline.label}</span>
                        {exactDateLabel &&
                          !['Completed', exactDateLabel].includes(deadline.label) && (
                            <span className="font-normal text-slate-400 dark:text-slate-500">
                              ({exactDateLabel})
                            </span>
                          )}
                      </span>

                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                        {priorityMeta.label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Desktop Subject */}
                <div className="hidden min-w-0 lg:block">
                  {subject ? (
                    <span
                      className="inline-flex max-w-full items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
                      title={subject.name}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                        style={{ backgroundColor: subject.color ?? '#64748B' }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{subject.name}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                  )}
                </div>

                {/* Desktop Due Date */}
                <div className="hidden min-w-0 lg:block">
                  <p className={`flex items-center gap-1 text-xs font-medium ${deadline.textClass}`}>
                    {overdue && <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{deadline.label}</span>
                  </p>
                  {exactDateLabel && deadline.label !== exactDateLabel && (
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                      {exactDateLabel}
                    </p>
                  )}
                </div>

                {/* Desktop Priority */}
                <div className="hidden lg:block">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span
                      className={`h-2 w-2 rounded-full ${priorityMeta.dotClass}`}
                      aria-hidden="true"
                    />
                    {priorityMeta.label}
                  </span>
                </div>

                {/* Status selector (desktop inline, mobile paired with actions) */}
                <div className="flex items-center justify-between gap-2 pl-8 lg:pl-0">
                  <select
                    value={assignment.status}
                    disabled={isBusy}
                    onChange={(e) =>
                      onStatusChange(assignment, e.target.value as AssignmentStatus)
                    }
                    aria-label={`Change status for ${assignment.title}`}
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-full"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  {/* Actions button on mobile */}
                  <div
                    className="relative lg:hidden"
                    ref={menuOpen ? menuContainerRef : undefined}
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setOpenMenuId(menuOpen ? null : assignment.id)}
                      aria-label={`Actions for ${assignment.title}`}
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {menuOpen && (
                      <RowActionsMenu
                        assignment={assignment}
                        isCompleted={isCompleted}
                        onView={() => {
                          setOpenMenuId(null);
                          onView(assignment);
                        }}
                        onEdit={() => {
                          setOpenMenuId(null);
                          onEdit(assignment);
                        }}
                        onToggleComplete={() => {
                          setOpenMenuId(null);
                          onStatusChange(assignment, isCompleted ? 'pending' : 'completed');
                        }}
                        onDelete={() => {
                          setOpenMenuId(null);
                          onDelete(assignment);
                        }}
                      />
                    )}
                  </div>
                </div>

                {/* Actions button on desktop */}
                <div
                  className="relative hidden justify-end lg:flex"
                  ref={menuOpen ? menuContainerRef : undefined}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setOpenMenuId(menuOpen ? null : assignment.id)}
                    aria-label={`Actions for ${assignment.title}`}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {menuOpen && (
                    <RowActionsMenu
                      assignment={assignment}
                      isCompleted={isCompleted}
                      onView={() => {
                        setOpenMenuId(null);
                        onView(assignment);
                      }}
                      onEdit={() => {
                        setOpenMenuId(null);
                        onEdit(assignment);
                      }}
                      onToggleComplete={() => {
                        setOpenMenuId(null);
                        onStatusChange(assignment, isCompleted ? 'pending' : 'completed');
                      }}
                      onDelete={() => {
                        setOpenMenuId(null);
                        onDelete(assignment);
                      }}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface RowActionsMenuProps {
  assignment: AssignmentRow;
  isCompleted: boolean;
  onView: () => void;
  onEdit: () => void;
  onToggleComplete: () => void;
  onDelete: () => void;
}

function RowActionsMenu({
  assignment,
  isCompleted,
  onView,
  onEdit,
  onToggleComplete,
  onDelete,
}: RowActionsMenuProps) {
  return (
    <div
      role="menu"
      aria-label={`Menu for ${assignment.title}`}
      className="absolute right-0 top-9 z-30 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
    >
      <button
        type="button"
        role="menuitem"
        onClick={onView}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Eye className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        View details
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={onEdit}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Pencil className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        Edit
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={onToggleComplete}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Check className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        {isCompleted ? 'Mark pending' : 'Mark completed'}
      </button>
      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
      <button
        type="button"
        role="menuitem"
        onClick={onDelete}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        Delete
      </button>
    </div>
  );
}
