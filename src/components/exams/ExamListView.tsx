import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  MapPin,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ExamRow, ExamStatus, SubjectRow } from '../../types/database';
import { ExamCountdown } from './ExamCountdown';
import { ExamTypeBadge } from './ExamTypeBadge';
import {
  EXAM_STATUS_OPTIONS,
  formatExamDateShort,
  formatExamTimeRange,
  getExamTypeMeta,
} from './examUtils';

interface ExamListViewProps {
  exams: ExamRow[];
  subjectMap: Map<string, SubjectRow>;
  busyId: string | null;
  onView: (exam: ExamRow) => void;
  onEdit: (exam: ExamRow) => void;
  onStatusChange: (exam: ExamRow, status: ExamStatus) => void;
  onDelete: (exam: ExamRow) => void;
}

export function ExamListView({
  exams,
  subjectMap,
  busyId,
  onView,
  onEdit,
  onStatusChange,
  onDelete,
}: ExamListViewProps) {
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
      {/* Desktop header */}
      <div className="hidden grid-cols-[minmax(0,1fr)_150px_100px_150px_124px_44px] items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 lg:grid">
        <span>Exam</span>
        <span>Subject</span>
        <span>Type</span>
        <span>Date &amp; time</span>
        <span>Status</span>
        <span className="sr-only">Actions</span>
      </div>

      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {exams.map((exam) => {
          const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
          const typeMeta = getExamTypeMeta(exam.exam_type);
          const isCompleted = exam.status === 'completed';
          const isCancelled = exam.status === 'cancelled';
          const isBusy = busyId === exam.id;
          const menuOpen = openMenuId === exam.id;

          return (
            <li
              key={exam.id}
              className={`relative transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                isBusy ? 'opacity-65' : ''
              }`}
            >
              <div className="flex flex-col gap-3 px-4 py-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_150px_100px_150px_124px_44px] lg:items-center lg:gap-3 lg:py-3">
                {/* Title + Venue + Mobile metadata */}
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onView(exam)}
                    className={`block max-w-full truncate text-left text-sm font-medium transition-colors hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:text-blue-400 ${
                      isCancelled
                        ? 'text-slate-400 line-through dark:text-slate-500'
                        : isCompleted
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {exam.title}
                  </button>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {exam.location && (
                      <span className="inline-flex max-w-[220px] items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{exam.location}</span>
                      </span>
                    )}

                    {/* Mobile / tablet inline metadata */}
                    <span className="lg:hidden">{typeMeta.label}</span>
                    {subject && (
                      <span className="inline-flex max-w-[160px] items-center gap-1.5 lg:hidden">
                        <span
                          className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                          style={{ backgroundColor: subject.color ?? '#64748B' }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{subject.subject_code || subject.name}</span>
                      </span>
                    )}
                    <span className="tabular-nums lg:hidden">
                      {formatExamDateShort(exam.exam_date, now.getFullYear())}
                    </span>
                    <ExamCountdown exam={exam} now={now} className="lg:hidden" />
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

                {/* Desktop Type */}
                <div className="hidden lg:block">
                  <ExamTypeBadge examType={exam.exam_type} />
                </div>

                {/* Desktop Date & Time & Countdown */}
                <div className="hidden min-w-0 lg:block">
                  <p className="text-xs font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    {formatExamDateShort(exam.exam_date, now.getFullYear())}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatExamTimeRange(exam.start_time, exam.end_time)}
                  </p>
                  {exam.status === 'scheduled' && (
                    <div className="mt-0.5">
                      <ExamCountdown exam={exam} now={now} />
                    </div>
                  )}
                </div>

                {/* Status selector + mobile menu */}
                <div className="flex items-center justify-between gap-2 lg:block">
                  <select
                    value={exam.status}
                    disabled={isBusy}
                    onChange={(e) => onStatusChange(exam, e.target.value as ExamStatus)}
                    aria-label={`Change status for ${exam.title}`}
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-full"
                  >
                    {EXAM_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  <div
                    className="relative lg:hidden"
                    ref={menuOpen ? menuContainerRef : undefined}
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setOpenMenuId(menuOpen ? null : exam.id)}
                      aria-label={`Actions for ${exam.title}`}
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {menuOpen && (
                      <ExamRowMenu
                        exam={exam}
                        onView={() => {
                          setOpenMenuId(null);
                          onView(exam);
                        }}
                        onEdit={() => {
                          setOpenMenuId(null);
                          onEdit(exam);
                        }}
                        onSetStatus={(nextStatus) => {
                          setOpenMenuId(null);
                          onStatusChange(exam, nextStatus);
                        }}
                        onDelete={() => {
                          setOpenMenuId(null);
                          onDelete(exam);
                        }}
                      />
                    )}
                  </div>
                </div>

                {/* Desktop actions */}
                <div
                  className="relative hidden justify-end lg:flex"
                  ref={menuOpen ? menuContainerRef : undefined}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setOpenMenuId(menuOpen ? null : exam.id)}
                    aria-label={`Actions for ${exam.title}`}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {menuOpen && (
                    <ExamRowMenu
                      exam={exam}
                      onView={() => {
                        setOpenMenuId(null);
                        onView(exam);
                      }}
                      onEdit={() => {
                        setOpenMenuId(null);
                        onEdit(exam);
                      }}
                      onSetStatus={(nextStatus) => {
                        setOpenMenuId(null);
                        onStatusChange(exam, nextStatus);
                      }}
                      onDelete={() => {
                        setOpenMenuId(null);
                        onDelete(exam);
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

interface ExamRowMenuProps {
  exam: ExamRow;
  onView: () => void;
  onEdit: () => void;
  onSetStatus: (status: ExamStatus) => void;
  onDelete: () => void;
}

function ExamRowMenu({
  exam,
  onView,
  onEdit,
  onSetStatus,
  onDelete,
}: ExamRowMenuProps) {
  return (
    <div
      role="menu"
      aria-label={`Menu for ${exam.title}`}
      className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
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
      {exam.status !== 'completed' && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onSetStatus('completed')}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <CheckCircle2
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          Mark completed
        </button>
      )}
      {exam.status === 'scheduled' && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onSetStatus('cancelled')}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Ban className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          Cancel exam
        </button>
      )}
      {exam.status !== 'scheduled' && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onSetStatus('scheduled')}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          {exam.status === 'cancelled' ? 'Restore to scheduled' : 'Mark scheduled'}
        </button>
      )}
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
