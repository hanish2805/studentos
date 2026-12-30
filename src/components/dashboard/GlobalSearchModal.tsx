import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ClipboardList,
  LayoutDashboard,
  MessageSquare,
  Search,
  Settings,
  SlidersHorizontal,
  Target,
  Timer,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { STUDENTOS_MODULES } from '../../config/modules';
import { ModuleIcon } from '../common/ModuleIcon';

interface SearchEntry {
  id: string;
  label: string;
  description: string;
  group: string;
  route: string;
  icon: 'dashboard' | 'assistant' | 'assignments' | 'study-sessions' | 'study-analytics' | 'study-goals' | 'notifications' | 'notification-settings' | 'profile' | 'settings' | 'study-planner' | 'exam-prep' | 'projects' | 'programming';
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const BASE_ENTRIES: SearchEntry[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Overview, schedule, deadlines, and activity',
    group: 'Workspace',
    route: '/app',
    icon: 'dashboard',
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    description: 'Ask study questions through the Gemini backend',
    group: 'Workspace',
    route: '/app/assistant',
    icon: 'assistant',
  },
  ...STUDENTOS_MODULES.slice(0, 1).map((mod) => ({
    id: mod.key,
    label: mod.sidebarLabel,
    description: `${mod.title} · ${mod.phaseLabel}`,
    group: 'Modules',
    route: mod.route,
    icon: mod.key,
  })),
  {
    id: 'assignments',
    label: 'Assignment Management',
    description: 'Track deadlines, priorities, list & calendar views · Active',
    group: 'Modules',
    route: '/app/modules/assignments',
    icon: 'assignments',
  },
  ...STUDENTOS_MODULES.slice(1).map((mod) => ({
    id: mod.key,
    label: mod.sidebarLabel,
    description: `${mod.title} · ${mod.phaseLabel}`,
    group: 'Modules',
    route: mod.route,
    icon: mod.key,
  })),
  {
    id: 'study-sessions',
    label: 'Study Sessions',
    description: 'Live study timer, session logs, revision history & progress · Active',
    group: 'Modules',
    route: '/app/modules/study-sessions',
    icon: 'study-sessions',
  },
  {
    id: 'study-analytics',
    label: 'Study Analytics',
    description: 'Streaks, charts, subject focus, revision intelligence & exam readiness · Active',
    group: 'Modules',
    route: '/app/modules/study-analytics',
    icon: 'study-analytics',
  },
  {
    id: 'study-goals',
    label: 'Study Goals',
    description: 'Measurable study goals, progress tracking, deadlines & smart planning · Active',
    group: 'Modules',
    route: '/app/modules/study-goals',
    icon: 'study-goals',
  },
  {
    id: 'notifications',
    label: 'Notification Center',
    description: 'Unread alerts, deadline reminders, archived notices & activity · Active',
    group: 'Modules',
    route: '/app/modules/notifications',
    icon: 'notifications',
  },
  {
    id: 'notification-settings',
    label: 'Notification Settings',
    description: 'Categories, lead times, quiet hours & scheduled reminders · Active',
    group: 'Modules',
    route: '/app/modules/notification-settings',
    icon: 'notification-settings',
  },
  {
    id: 'profile',
    label: 'Profile',
    description: 'Full name, college, course, and year of study',
    group: 'Account',
    route: '/app/profile',
    icon: 'profile',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Appearance, notifications, and session preferences',
    group: 'Account',
    route: '/app/settings',
    icon: 'settings',
  },
];

function EntryIcon({ icon }: { icon: SearchEntry['icon'] }) {
  switch (icon) {
    case 'dashboard':
      return <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'assistant':
      return <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'assignments':
      return <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'study-sessions':
      return <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'study-analytics':
      return <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'study-goals':
      return <Target className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'notifications':
      return <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'notification-settings':
      return <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'profile':
      return <User className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'settings':
      return <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />;
    default:
      return <ModuleIcon moduleKey={icon} className="h-4 w-4 shrink-0" />;
  }
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return BASE_ENTRIES;
    return BASE_ENTRIES.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmed) ||
        item.description.toLowerCase().includes(trimmed) ||
        item.group.toLowerCase().includes(trimmed),
    );
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length,
        );
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        navigate(results[activeIndex].route);
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, results, activeIndex, navigate]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to dashboard, modules, profile, or settings..."
            aria-label="Search workspace"
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No workspace destinations match &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {results.map((item, index) => {
                const isActive = index === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        navigate(item.route);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          <EntryIcon icon={item.icon} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.label}</p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          <span>Use arrow keys to navigate, Enter to open</span>
          <span className="font-mono">Esc</span>
        </div>
      </div>
    </div>
  );
}
