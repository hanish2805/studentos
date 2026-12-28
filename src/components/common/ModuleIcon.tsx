import { BookOpenCheck, CalendarDays, Code2, Users } from 'lucide-react';
import type { ModuleKey } from '../../config/modules';

interface ModuleIconProps {
  moduleKey: ModuleKey;
  className?: string;
}

export function ModuleIcon({ moduleKey, className = 'h-5 w-5' }: ModuleIconProps) {
  switch (moduleKey) {
    case 'study-planner':
      return <CalendarDays className={className} aria-hidden="true" />;
    case 'exam-prep':
      return <BookOpenCheck className={className} aria-hidden="true" />;
    case 'projects':
      return <Users className={className} aria-hidden="true" />;
    case 'programming':
      return <Code2 className={className} aria-hidden="true" />;
  }
}
