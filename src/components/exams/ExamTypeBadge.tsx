import type { ExamType } from '../../types/database';
import { getExamTypeMeta } from './examUtils';

interface ExamTypeBadgeProps {
  examType: ExamType;
  className?: string;
}

export function ExamTypeBadge({ examType, className = '' }: ExamTypeBadgeProps) {
  const meta = getExamTypeMeta(examType);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
