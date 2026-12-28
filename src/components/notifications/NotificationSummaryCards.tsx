import { Archive, Bell, CheckCheck, MailOpen } from 'lucide-react';
import type { NormalizedNotificationSummary } from './notificationUtils';

interface NotificationSummaryCardsProps {
  summary: NormalizedNotificationSummary;
  loading?: boolean;
}

export function NotificationSummaryCards({
  summary,
  loading = false,
}: NotificationSummaryCardsProps) {
  const highPriorityUnread = summary.urgentUnreadCount + summary.highUnreadCount;

  const cards = [
    {
      label: 'Total Notifications',
      value: loading ? '—' : String(summary.totalActive),
      detail: loading ? 'Loading...' : 'Unread, read, and archived',
      icon: Bell,
      toneClass:
        'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
    {
      label: 'Unread',
      value: loading ? '—' : String(summary.unreadCount),
      detail: loading
        ? 'Loading...'
        : summary.urgentUnreadCount > 0
          ? `${summary.urgentUnreadCount} urgent · ${summary.highUnreadCount} high`
          : highPriorityUnread > 0
            ? `${highPriorityUnread} high priority`
            : summary.unreadCount === 0
              ? 'All caught up'
              : 'Waiting for review',
      icon: MailOpen,
      toneClass:
        summary.urgentUnreadCount > 0
          ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
          : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    },
    {
      label: 'Read',
      value: loading ? '—' : String(summary.readCount),
      detail: loading ? 'Loading...' : 'Reviewed notifications',
      icon: CheckCheck,
      toneClass:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    },
    {
      label: 'Archived',
      value: loading ? '—' : String(summary.archivedCount),
      detail: loading ? 'Loading...' : 'Stored for reference',
      icon: Archive,
      toneClass:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
    },
  ];

  return (
    <section
      aria-label="Notification summary"
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${card.toneClass}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
              {card.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
              {card.detail}
            </p>
          </div>
        );
      })}
    </section>
  );
}
