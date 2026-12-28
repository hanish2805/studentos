import { useEffect } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExamRow,
  ExamStatus,
  SubjectRow,
  SyllabusTopicRow,
} from '../../types/database';
import { ExamTopicSelector } from '../syllabus/ExamTopicSelector';
import { ExamCountdown } from './ExamCountdown';
import { ExamTypeBadge } from './ExamTypeBadge';
import {
  EXAM_STATUS_OPTIONS,
  formatExamDateDisplay,
  formatExamTimeRange,
  formatTimestampDisplay,
  getExamStatusMeta,
} from './examUtils';

interface ExamDetailModalProps {
  exam: ExamRow | null;
  subject?: SubjectRow;
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  linkedTopicIds: string[];
  busy?: boolean;
  linksBusy?: boolean;
  onClose: () => void;
  onEdit: (exam: ExamRow) => void;
  onDelete: (exam: ExamRow) => void;
  onStatusChange: (exam: ExamRow, status: ExamStatus) => void;
  onLinkTopics: (examId: string, topicIds: string[]) => Promise<void>;
  onUnlinkTopic: (examId: string, topicId: string) => Promise<void>;
}

export function ExamDetailModal({
  exam,
  subject,
  subjects,
  topics,
  linkedTopicIds,
  busy = false,
  linksBusy = false,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
  onLinkTopics,
  onUnlinkTopic,
}: ExamDetailModalProps) {
  useEffect(() => {
    if (!exam) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exam, onClose]);

  if (!exam) return null;

  const statusMeta = getExamStatusMeta(exam.status);
  const isCompleted = exam.status === 'completed';
  const isCancelled = exam.status === 'cancelled';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-detail-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ExamTypeBadge examType={exam.exam_type} />
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              {exam.status === 'scheduled' && <ExamCountdown exam={exam} />}
            </div>

            <h2
              id="exam-detail-title"
              className={`break-words text-lg font-semibold leading-snug text-slate-950 dark:text-white ${
                exam.status !== 'scheduled' ? 'opacity-80' : ''
              }`}
            >
              {exam.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam details"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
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
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Date &amp; time
              </dt>
              <dd className="mt-1 space-y-0.5">
                <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{formatExamDateDisplay(exam.exam_date)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{formatExamTimeRange(exam.start_time, exam.end_time)}</span>
                </div>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Location / venue
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{exam.location || 'Not specified'}</span>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Update status
              </dt>
              <dd className="mt-1">
                <select
                  value={exam.status}
                  disabled={busy}
                  onChange={(e) => onStatusChange(exam, e.target.value as ExamStatus)}
                  aria-label="Update exam status"
                  className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {EXAM_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
          </dl>

          <div>
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Description / notes
            </h3>
            {exam.description ? (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {exam.description}
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">
                No notes added for this exam.
              </p>
            )}
          </div>

          <ExamTopicSelector
            exam={exam}
            subjects={subjects}
            topics={topics}
            linkedTopicIds={linkedTopicIds}
            busy={linksBusy}
            onLinkTopics={onLinkTopics}
            onUnlinkTopic={onUnlinkTopic}
          />

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>Created {formatTimestampDisplay(exam.created_at)}</span>
            <span>Updated {formatTimestampDisplay(exam.updated_at)}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(exam)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {exam.status === 'scheduled' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(exam, 'cancelled')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel exam
              </button>
            )}

            {isCancelled ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(exam, 'scheduled')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restore to scheduled
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onStatusChange(exam, isCompleted ? 'scheduled' : 'completed')
                }
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isCompleted ? 'Mark scheduled' : 'Mark completed'}
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onClose();
                onEdit(exam);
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
