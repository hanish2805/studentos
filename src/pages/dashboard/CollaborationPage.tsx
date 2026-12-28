import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Users } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { InviteMemberModal } from '../../components/collaboration/InviteMemberModal';
import { PendingInvitationsBanner } from '../../components/collaboration/PendingInvitationsBanner';
import { TeamDetailPanel } from '../../components/collaboration/TeamDetailPanel';
import { TeamFormModal } from '../../components/collaboration/TeamFormModal';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  canManageInvitations,
  getRoleLabel,
} from '../../components/collaboration/collaborationUtils';
import {
  createCollaborationTeam,
  deleteCollaborationTeam,
  fetchCollaborationTeams,
  fetchIncomingInvitations,
  fetchMyTeamRoles,
  fetchTeamActivity,
  fetchTeamInvitations,
  fetchTeamMemberProfiles,
  fetchTeamSharedStudyProgress,
  inviteStudentByEmail,
  leaveCollaborationTeam,
  removeTeamMember,
  respondToTeamInvitation,
  revokeTeamInvitation,
  updateCollaborationTeam,
  updateTeamMemberRole,
  type SaveTeamInput,
} from '../../services/collaborationService';
import type {
  CollaborationInvitableRole,
  CollaborationRole,
  CollaborationTeamActivityRow,
  CollaborationTeamInvitationRow,
  CollaborationTeamRow,
  IncomingTeamInvitation,
  TeamMemberProfile,
  TeamSharedStudyProgress,
} from '../../types/database';

export function CollaborationPage() {
  useDocumentTitle('Collaboration Hub');
  const { user } = useAuth();
  const location = useLocation();

  const [teams, setTeams] = useState<CollaborationTeamRow[]>([]);
  const [roleByTeamId, setRoleByTeamId] = useState<Record<string, CollaborationRole>>({});
  const [incomingInvitations, setIncomingInvitations] = useState<IncomingTeamInvitation[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [members, setMembers] = useState<TeamMemberProfile[]>([]);
  const [sharedProgress, setSharedProgress] = useState<TeamSharedStudyProgress[]>([]);
  const [invitations, setInvitations] = useState<CollaborationTeamInvitationRow[]>([]);
  const [activity, setActivity] = useState<CollaborationTeamActivityRow[]>([]);

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<CollaborationTeamRow | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);

  const selectedTeam = teams.find((t) => t.id === selectedTeamId) ?? null;

  const getRoleForTeam = useCallback(
    (team: CollaborationTeamRow): CollaborationRole => {
      if (user?.id === team.owner_id) return 'owner';
      return roleByTeamId[team.id] ?? 'member';
    },
    [roleByTeamId, user?.id]
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [teamList, pendingList, rolesMap] = await Promise.all([
        fetchCollaborationTeams(),
        fetchIncomingInvitations(),
        fetchMyTeamRoles(),
      ]);
      setTeams(teamList);
      setIncomingInvitations(pendingList);
      setRoleByTeamId(rolesMap);
      setSelectedTeamId((prev) => {
        if (prev && teamList.some((t) => t.id === prev)) return prev;
        return teamList[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Collaboration Hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTeamDetails = useCallback(
    async (team: CollaborationTeamRow) => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const callerRole = getRoleForTeam(team);
        const [memberRows, progressRows, activityRows, inviteRows] = await Promise.all([
          fetchTeamMemberProfiles(team.id),
          fetchTeamSharedStudyProgress(team.id),
          fetchTeamActivity(team.id),
          canManageInvitations(callerRole) ? fetchTeamInvitations(team.id) : Promise.resolve([]),
        ]);
        setMembers(memberRows);
        setSharedProgress(progressRows);
        setActivity(activityRows);
        setInvitations(inviteRows);
      } catch (err: unknown) {
        setDetailError(err instanceof Error ? err.message : 'Unable to load team details.');
      } finally {
        setDetailLoading(false);
      }
    },
    [getRoleForTeam]
  );

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const state = location.state as { openCreate?: boolean } | null;
    if (state?.openCreate) {
      setEditingTeam(null);
      setTeamModalOpen(true);
    }
  }, [location.state]);

  useEffect(() => {
    if (selectedTeam) {
      void loadTeamDetails(selectedTeam);
    } else {
      setMembers([]);
      setSharedProgress([]);
      setInvitations([]);
      setActivity([]);
    }
  }, [selectedTeam, loadTeamDetails]);

  const handleSaveTeam = async (input: SaveTeamInput) => {
    setSavingTeam(true);
    setFeedback(null);
    try {
      if (editingTeam) {
        const updated = await updateCollaborationTeam(editingTeam.id, input);
        setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        setFeedback(`Updated "${updated.name}".`);
        await loadTeamDetails(updated);
      } else {
        const created = await createCollaborationTeam(input);
        setTeams((prev) => [created, ...prev]);
        setSelectedTeamId(created.id);
        setFeedback(`Created team "${created.name}".`);
      }
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!selectedTeam) return;
    await deleteCollaborationTeam(selectedTeam.id);
    setFeedback(`Deleted team "${selectedTeam.name}".`);
    await loadWorkspace();
  };

  const handleLeaveTeam = async () => {
    if (!selectedTeam) return;
    await leaveCollaborationTeam(selectedTeam.id);
    setFeedback(`You left "${selectedTeam.name}".`);
    await loadWorkspace();
  };

  const handleInviteStudent = async (
    email: string,
    message?: string,
    role: CollaborationInvitableRole = 'member'
  ) => {
    if (!selectedTeam) return;
    setSendingInvite(true);
    try {
      await inviteStudentByEmail(selectedTeam.id, email, message, role);
      setFeedback(`Invitation sent to ${email} as ${role}.`);
      await loadTeamDetails(selectedTeam);
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespondInvitation = async (invitationId: string, decision: 'accept' | 'reject') => {
    setRespondingInviteId(invitationId);
    setError(null);
    setFeedback(null);
    try {
      await respondToTeamInvitation(invitationId, decision);
      setFeedback(
        decision === 'accept'
          ? 'Invitation accepted. Welcome to the team!'
          : 'Invitation declined.'
      );
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to respond to invitation.');
    } finally {
      setRespondingInviteId(null);
    }
  };

  const handleRemoveMember = async (memberUserId: string) => {
    if (!selectedTeam) return;
    await removeTeamMember(selectedTeam.id, memberUserId);
    setFeedback('Member removed from the team.');
    await loadTeamDetails(selectedTeam);
  };

  const handleUpdateMemberRole = async (
    memberUserId: string,
    newRole: CollaborationInvitableRole
  ) => {
    if (!selectedTeam) return;
    await updateTeamMemberRole(selectedTeam.id, memberUserId, newRole);
    setFeedback(`Updated member role to ${newRole}.`);
    await loadTeamDetails(selectedTeam);
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!selectedTeam) return;
    await revokeTeamInvitation(invitationId);
    setFeedback('Pending invitation revoked.');
    await loadTeamDetails(selectedTeam);
  };

  const activeTeamsCount = teams.filter((t) => !t.is_archived).length;
  const ownedTeamsCount = teams.filter((t) => t.owner_id === user?.id).length;

  return (
    <DashboardShell title="Collaboration Hub">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              Collaboration Hub
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Organize study teams, manage student invitations, and follow shared academic progress.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTeam(null);
                setTeamModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <Plus className="h-4 w-4" />
              New Team
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Teams</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : activeTeamsCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Teams Owned</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : ownedTeamsCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Invitations</p>
            <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums dark:text-white">
              {loading ? '—' : incomingInvitations.length}
            </p>
          </div>
        </div>

        {error && <AlertBanner variant="error">{error}</AlertBanner>}
        {feedback && <AlertBanner variant="success">{feedback}</AlertBanner>}

        {/* Incoming Pending Invitations */}
        <PendingInvitationsBanner
          invitations={incomingInvitations}
          busyId={respondingInviteId}
          onRespond={handleRespondInvitation}
        />

        {/* Workspace Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-64 animate-pulse rounded-xl bg-slate-100 lg:col-span-4 dark:bg-slate-800" />
            <div className="h-64 animate-pulse rounded-xl bg-slate-100 lg:col-span-8 dark:bg-slate-800" />
          </div>
        ) : teams.length === 0 ? (
          <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Users className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-950 dark:text-white">
              No teams yet
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
              Create your first study or project team to invite classmates and track shared study progress together.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTeam(null);
                setTeamModalOpen(true);
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              <Plus className="h-4 w-4" />
              Create Your First Team
            </button>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Team Sidebar List */}
            <aside className="space-y-2 lg:col-span-4">
              {teams.map((team) => {
                const selected = team.id === selectedTeamId;
                const role = getRoleForTeam(team);
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setSelectedTeamId(team.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{team.name}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          selected
                            ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {team.is_archived ? 'Archived' : getRoleLabel(role)}
                      </span>
                    </div>
                    {team.course_code && (
                      <p
                        className={`mt-1 font-mono text-xs ${
                          selected ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {team.course_code}
                      </p>
                    )}
                    {team.description && (
                      <p
                        className={`mt-1.5 line-clamp-2 text-xs ${
                          selected ? 'text-slate-200 dark:text-slate-700' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {team.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </aside>

            {/* Team Detail Dashboard */}
            <div className="lg:col-span-8">
              {selectedTeam && user && (
                <TeamDetailPanel
                  team={selectedTeam}
                  currentUserId={user.id}
                  currentUserRole={getRoleForTeam(selectedTeam)}
                  members={members}
                  sharedProgress={sharedProgress}
                  invitations={invitations}
                  activity={activity}
                  loading={detailLoading}
                  error={detailError}
                  onEditTeam={() => {
                    setEditingTeam(selectedTeam);
                    setTeamModalOpen(true);
                  }}
                  onDeleteTeam={handleDeleteTeam}
                  onLeaveTeam={handleLeaveTeam}
                  onInviteMember={() => setInviteModalOpen(true)}
                  onRemoveMember={handleRemoveMember}
                  onUpdateMemberRole={handleUpdateMemberRole}
                  onRevokeInvitation={handleRevokeInvitation}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <TeamFormModal
        open={teamModalOpen}
        initialTeam={editingTeam}
        saving={savingTeam}
        onClose={() => setTeamModalOpen(false)}
        onSubmit={handleSaveTeam}
      />

      {selectedTeam && (
        <InviteMemberModal
          open={inviteModalOpen}
          teamName={selectedTeam.name}
          canAssignLeader={getRoleForTeam(selectedTeam) === 'owner'}
          sending={sendingInvite}
          onClose={() => setInviteModalOpen(false)}
          onInvite={handleInviteStudent}
        />
      )}
    </DashboardShell>
  );
}
