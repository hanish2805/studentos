import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Crown,
  LogOut,
  MailPlus,
  Pencil,
  Shield,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  canManageInvitations,
  canRemoveTeamMember,
  canRevokeTeamInvitation,
  computeTeamProgressTotals,
  formatMinutesCompact,
  formatRelativeTimestamp,
  getActivityEventLabel,
  getInvitationStatusLabel,
  getRoleBadgeStyle,
  getRoleLabel,
  getUserInitials,
} from './collaborationUtils';
import type {
  CollaborationInvitableRole,
  CollaborationRole,
  CollaborationTeamActivityRow,
  CollaborationTeamInvitationRow,
  CollaborationTeamRow,
  TeamMemberProfile,
  TeamSharedStudyProgress,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';

type DetailTab = 'overview' | 'members' | 'invitations' | 'activity';

interface TeamDetailPanelProps {
  team: CollaborationTeamRow;
  currentUserId: string;
  currentUserRole: CollaborationRole;
  members: TeamMemberProfile[];
  sharedProgress: TeamSharedStudyProgress[];
  invitations: CollaborationTeamInvitationRow[];
  activity: CollaborationTeamActivityRow[];
  loading: boolean;
  error: string | null;
  onEditTeam: () => void;
  onDeleteTeam: () => Promise<void>;
  onLeaveTeam: () => Promise<void>;
  onInviteMember: () => void;
  onRemoveMember: (memberUserId: string) => Promise<void>;
  onUpdateMemberRole: (memberUserId: string, newRole: CollaborationInvitableRole) => Promise<void>;
  onRevokeInvitation: (invitationId: string) => Promise<void>;
}

export function TeamDetailPanel({
  team,
  currentUserId,
  currentUserRole,
  members,
  sharedProgress,
  invitations,
  activity,
  loading,
  error,
  onEditTeam,
  onDeleteTeam,
  onLeaveTeam,
  onInviteMember,
  onRemoveMember,
  onUpdateMemberRole,
  onRevokeInvitation,
}: TeamDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isOwner = currentUserRole === 'owner' || team.owner_id === currentUserId;
  const effectiveRole: CollaborationRole = isOwner ? 'owner' : currentUserRole;
  const canInvite = canManageInvitations(effectiveRole) && !team.is_archived;
  const totals = computeTeamProgressTotals(sharedProgress);
  const nowMs = Date.now();
  const isInvitationExpired = (inv: CollaborationTeamInvitationRow) =>
    inv.status === 'pending' && new Date(inv.expires_at).getTime() <= nowMs;
  const pendingInvitations = invitations.filter(
    (inv) => inv.status === 'pending' && !isInvitationExpired(inv)
  );

  useEffect(() => {
    setConfirmDelete(false);
    setConfirmLeave(false);
    setConfirmRemoveUserId(null);
    setConfirmRevokeId(null);
    setActionError(null);
  }, [team.id]);

  useEffect(() => {
    if (activeTab === 'invitations' && !canManageInvitations(effectiveRole)) {
      setActiveTab('overview');
    }
  }, [activeTab, effectiveRole]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    setActionError(null);
    try {
      await fn();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Action failed. Please try again.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              {team.name}
            </h2>
            {team.course_code && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {team.course_code}
              </span>
            )}
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${getRoleBadgeStyle(effectiveRole)}`}
            >
              {getRoleLabel(effectiveRole)}
            </span>
            {team.is_archived && (
              <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-400">
                Archived
              </span>
            )}
          </div>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {team.description || 'No description added yet.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canInvite && (
            <button
              type="button"
              onClick={onInviteMember}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <MailPlus className="h-3.5 w-3.5" />
              Add Member
            </button>
          )}
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={onEditTeam}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLeave((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Team
            </button>
          )}
        </div>
      </div>

      {/* Inline Confirmations */}
      {confirmDelete && isOwner && (
        <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/30">
          <p className="text-sm text-red-900 dark:text-red-200">
            Delete <strong>{team.name}</strong> permanently? All memberships, pending invitations, and activity history for this team will be removed.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100 dark:border-red-800 dark:text-red-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyKey === 'delete-team'}
              onClick={() => runAction('delete-team', onDeleteTeam)}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busyKey === 'delete-team' ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      )}

      {confirmLeave && !isOwner && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/30">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            Leave <strong>{team.name}</strong>? You will need a new invitation to rejoin.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyKey === 'leave-team'}
              onClick={() => runAction('leave-team', onLeaveTeam)}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {busyKey === 'leave-team' ? 'Leaving...' : 'Confirm Leave'}
            </button>
          </div>
        </div>
      )}

      {(error || actionError) && <AlertBanner variant="error">{actionError || error}</AlertBanner>}

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'overview', label: 'Progress', icon: BarChart3 },
            { id: 'members', label: `Members (${members.length})`, icon: Users },
            ...(canManageInvitations(effectiveRole)
              ? [{ id: 'invitations' as const, label: `Invitations (${pendingInvitations.length})`, icon: MailPlus }]
              : []),
            { id: 'activity', label: 'Activity', icon: Activity },
          ] as Array<{ id: DetailTab; label: string; icon: typeof Users }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-slate-950 text-slate-950 dark:border-white dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3 py-6">
          <div className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-24 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : activeTab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500 dark:text-slate-400">Team Study Time</p>
              <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums dark:text-white">
                {formatMinutesCompact(totals.totalStudyMinutes)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed Sessions</p>
              <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums dark:text-white">
                {totals.totalCompletedSessions}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500 dark:text-slate-400">Topics Completed</p>
              <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums dark:text-white">
                {totals.totalCompletedTopics}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg. Completion</p>
              <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums dark:text-white">
                {totals.avgCompletionPercent}%
              </p>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Shared Study Progress
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Aggregated metrics only · private notes stay private
              </span>
            </div>

            {sharedProgress.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No study progress recorded by team members yet.
              </p>
            ) : (
              <div className="space-y-3">
                {sharedProgress.map((item) => {
                  const pct = Math.min(100, Math.max(0, Math.round(Number(item.completion_percent) || 0)));
                  return (
                    <div
                      key={item.user_id}
                      className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {getUserInitials(item.full_name)}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-slate-950 dark:text-white">
                              {item.full_name}
                              {item.user_id === currentUserId && (
                                <span className="ml-1.5 text-xs font-normal text-slate-500">(You)</span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {formatMinutesCompact(item.total_study_minutes)} studied · {item.completed_sessions} sessions · {item.total_revisions} revisions
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {item.completed_topics}/{item.total_topics} topics ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-slate-900 transition-all dark:bg-emerald-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'members' ? (
        <div className="space-y-3">
          {canInvite && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isOwner
                  ? 'Owners can promote members to leader, invite new members, and manage access.'
                  : 'Leaders can invite and remove regular members.'}
              </p>
              <button
                type="button"
                onClick={onInviteMember}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <MailPlus className="h-3.5 w-3.5" />
                Add Member
              </button>
            </div>
          )}

          {members.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No members found.
            </p>
          ) : (
            members.map((member) => {
              const memberIsOwner = member.role === 'owner';
              const memberIsLeader = member.role === 'leader';
              const allowRemove =
                member.user_id !== currentUserId &&
                canRemoveTeamMember(effectiveRole, member.role);

              return (
                <div
                  key={member.user_id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {getUserInitials(member.full_name)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-950 dark:text-white">
                          {member.full_name}
                          {member.user_id === currentUserId && (
                            <span className="ml-1 text-xs font-normal text-slate-500">(You)</span>
                          )}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${getRoleBadgeStyle(member.role)}`}
                        >
                          {memberIsOwner && <Crown className="h-3 w-3" />}
                          {memberIsLeader && <Shield className="h-3 w-3" />}
                          {getRoleLabel(member.role)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {member.email}
                        {member.course_or_department ? ` · ${member.course_or_department}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                    {isOwner && !memberIsOwner && (
                      <select
                        aria-label={`Role for ${member.full_name}`}
                        disabled={busyKey === `role-${member.user_id}`}
                        value={member.role === 'leader' ? 'leader' : 'member'}
                        onChange={(e) => {
                          const nextRole = e.target.value as CollaborationInvitableRole;
                          void runAction(`role-${member.user_id}`, () =>
                            onUpdateMemberRole(member.user_id, nextRole)
                          );
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="member">Member</option>
                        <option value="leader">Leader</option>
                      </select>
                    )}

                    {allowRemove &&
                      (confirmRemoveUserId === member.user_id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveUserId(null)}
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `remove-${member.user_id}`}
                            onClick={() =>
                              runAction(`remove-${member.user_id}`, async () => {
                                await onRemoveMember(member.user_id);
                                setConfirmRemoveUserId(null);
                              })
                            }
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {busyKey === `remove-${member.user_id}` ? 'Removing...' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUserId(member.user_id)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeTab === 'invitations' && canManageInvitations(effectiveRole) ? (
        <div className="space-y-3">
          {invitations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No invitations have been sent for this team yet.
              </p>
              {canInvite && (
                <button
                  type="button"
                  onClick={onInviteMember}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                >
                  <MailPlus className="h-3.5 w-3.5" />
                  Add / Invite Member
                </button>
              )}
            </div>
          ) : (
            invitations.map((inv) => {
              const expiredPending = isInvitationExpired(inv);
              const displayStatus = expiredPending ? 'expired' : inv.status;
              const allowRevoke =
                inv.status === 'pending' &&
                !expiredPending &&
                canRevokeTeamInvitation(effectiveRole, inv.role);
              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-slate-950 dark:text-white">
                        {inv.invited_email}
                      </p>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${getRoleBadgeStyle(inv.role)}`}
                      >
                        {getRoleLabel(inv.role)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sent {formatRelativeTimestamp(inv.created_at)} ·{' '}
                      {expiredPending ? 'Expired' : 'Expires'}{' '}
                      {new Date(inv.expires_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        displayStatus === 'pending'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                          : displayStatus === 'accepted'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {getInvitationStatusLabel(displayStatus)}
                    </span>
                    {allowRevoke &&
                      (confirmRevokeId === inv.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeId(null)}
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `revoke-${inv.id}`}
                            onClick={() =>
                              runAction(`revoke-${inv.id}`, async () => {
                                await onRevokeInvitation(inv.id);
                                setConfirmRevokeId(null);
                              })
                            }
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {busyKey === `revoke-${inv.id}` ? 'Revoking...' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeId(inv.id)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Revoke
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {activity.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No team activity recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {activity.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="space-y-0.5">
                    <p className="text-sm text-slate-900 dark:text-slate-100">{event.summary}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getActivityEventLabel(event.event_type)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-slate-400">
                    {formatRelativeTimestamp(event.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
