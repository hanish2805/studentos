import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { SyllabusTopicRow, SyllabusTopicStatus } from '../../types/database';
import {
  TOPIC_STATUS_OPTIONS,
  formatEstimatedMinutes,
  getDifficultyMeta,
} from './syllabusUtils';

interface SyllabusTopicCardProps {
  topic: SyllabusTopicRow;
  depth: number;
  hasChildren: boolean;
  childCount: number;
  isExpanded: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  busy: boolean;
  linkedExamCount: number;
  onToggleExpand: () => void;
  onStatusChange: (status: SyllabusTopicStatus) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddSubtopic: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function SyllabusTopicCard({
  topic,
  depth,
  hasChildren,
  childCount,
  isExpanded,
  canMoveUp,
  canMoveDown,
  busy,
  linkedExamCount,
  onToggleExpand,
  onStatusChange,
  onMoveUp,
  onMoveDown,
  onAddSubtopic,
  onEdit,
  onDelete,
}: SyllabusTopicCardProps) {
  const difficultyMeta = getDifficultyMeta(topic.difficulty);
  const indentPx = Math.min(depth, 5) * 20;

  return (
    <div
      className={`group flex flex-col gap-2.5 px-3 py-3 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:gap-3 sm:px-4 ${
        busy ? 'opacity-65' : ''
      }`}
      style={{ paddingLeft: `${12 + indentPx}px` }}
    >
      {/* Left: expand toggle + title + meta */}
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {hasChildren ? (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? `Collapse ${topic.title}` : `Expand ${topic.title}`}
            aria-expanded={isExpanded}
            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span
            className="mt-2 inline-block h-1.5 w-1.5 shrink-0 translate-x-[7px] rounded-full bg-slate-300 dark:bg-slate-600"
            aria-hidden="true"
          />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`truncate text-sm font-medium ${
                topic.status === 'mastered'
                  ? 'text-slate-600 dark:text-slate-300'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {topic.title}
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${difficultyMeta.badgeClass}`}
            >
              {difficultyMeta.label}
            </span>

            {childCount > 0 && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {childCount} {childCount === 1 ? 'subtopic' : 'subtopics'}
              </span>
            )}

            {linkedExamCount > 0 && (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {linkedExamCount} {linkedExamCount === 1 ? 'exam' : 'exams'}
              </span>
            )}
          </div>

          {(topic.description || topic.estimated_minutes !== null) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              {topic.estimated_minutes !== null && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatEstimatedMinutes(topic.estimated_minutes)}
                </span>
              )}
              {topic.description && (
                <span className="line-clamp-1 max-w-md">{topic.description}</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: status select + reorder + actions */}
      <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:shrink-0 sm:pl-0">
        <select
          value={topic.status}
          disabled={busy}
          onChange={(e) => onStatusChange(e.target.value as SyllabusTopicStatus)}
          aria-label={`Change status for ${topic.title}`}
          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          {TOPIC_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className="flex items-center">
          <button
            type="button"
            disabled={busy || !canMoveUp}
            onClick={onMoveUp}
            aria-label={`Move ${topic.title} up`}
            title="Move up"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={busy || !canMoveDown}
            onClick={onMoveDown}
            aria-label={`Move ${topic.title} down`}
            title="Move down"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onAddSubtopic}
          aria-label={`Add subtopic under ${topic.title}`}
          title="Add subtopic"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onEdit}
          aria-label={`Edit ${topic.title}`}
          title="Edit topic"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          aria-label={`Delete ${topic.title}`}
          title="Delete topic"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
