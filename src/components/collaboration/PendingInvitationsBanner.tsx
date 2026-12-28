import { Check, Inbox, X } from 'lucide-react';
import { formatRelativeTimestamp } from './collaborationUtils';
import type { IncomingTeamInvitation } from '../../types/database';

interface PendingInvitationsBannerProps {
  invitations: IncomingTeamInvitation[];
  busyId: string | null;
  onRespond: (invitationId: string, decision: 'accept' | 'reject') => void;
}

export function PendingInvitationsBanner({
  invitations,
  busyId,
  onRespond,
}: PendingInvitationsBannerProps) {
  if (invitations.length === 0) return null;

  return (
    <section
      aria-label="Pending team invitations"
      className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30"
    >
      <div className="mb-3 flex items-center gap-2">
        <Inbox className="h-4 w-4 text-blue-700 dark:text-blue-400" />
        <h2 className="text-sm font-semibold text-blue-950 dark:text-blue-100">
          Pending Team Invitations ({invitations.length})
        </h2>
      </div>

      <div className="space-y-3">
        {invitations.map((invite) => {
          const isBusy = busyId === invite.id;
          return (
            <div
              key={invite.id}
              className="flex flex-col gap-3 rounded-lg border border-blue-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    {invite.team_name}
                  </p>
                  {invite.course_code && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {invite.course_code}
                    </span>
                  )}
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                      invite.role === 'leader'
                        ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {invite.role === 'leader' ? 'Leader' : 'Member'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Invited by <span className="font-medium text-slate-800 dark:text-slate-200">{invite.inviter_name}</span>{' '}
                  · {formatRelativeTimestamp(invite.created_at)}
                </p>
                {invite.message && (
                  <p className="text-xs italic text-slate-600 dark:text-slate-400">
                    “{invite.message}”
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRespond(invite.id, 'reject')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                  Decline
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRespond(invite.id, 'accept')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isBusy ? 'Working...' : 'Accept'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
