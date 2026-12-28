import {
  isMissingRelationError,
  sortTeams,
  validateInvitationEmail,
  validateTeamInput,
} from '../components/collaboration/collaborationUtils';
import { getSupabaseClient } from '../lib/supabase';
import type {
  CollaborationInvitableRole,
  CollaborationRole,
  CollaborationTeamActivityRow,
  CollaborationTeamInvitationRow,
  CollaborationTeamRow,
  IncomingTeamInvitation,
  TeamMemberProfile,
  TeamSharedStudyProgress,
} from '../types/database';

export interface SaveTeamInput {
  name: string;
  description: string;
  course_code: string;
  is_archived?: boolean;
}

const TEAM_COLUMNS =
  'id, name, description, course_code, owner_id, is_archived, created_at, updated_at';

// Explicitly omit invitation_token_hash and invited_user_id so token hashes and
// pending account-existence signals are never requested by or exposed to the client.
const INVITATION_COLUMNS =
  'id, team_id, invited_by, invited_email, role, status, message, expires_at, responded_at, created_at, updated_at';

const ACTIVITY_COLUMNS = 'id, team_id, actor_id, event_type, summary, metadata, created_at';

async function getAuthenticatedContext() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return { supabase, userId: data.user.id, email: data.user.email?.toLowerCase() ?? '' };
}

function formatCollaborationError(err: unknown, fallback: string): Error {
  if (isMissingRelationError(err)) {
    return new Error(
      'Collaboration Hub database objects are not applied yet. Run migration 0009_collaboration_hub_upgrade.sql in Supabase first.'
    );
  }
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    const raw = (err as { message: string }).message;
    if (raw.trim()) return new Error(raw);
  }
  return new Error(fallback);
}

export async function fetchCollaborationTeams(): Promise<CollaborationTeamRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('collaboration_teams')
    .select(TEAM_COLUMNS)
    .order('updated_at', { ascending: false });

  if (error) throw formatCollaborationError(error, 'Unable to load collaboration teams.');
  return sortTeams((data ?? []) as CollaborationTeamRow[]);
}

export async function fetchMyTeamRoles(): Promise<Record<string, CollaborationRole>> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('collaboration_team_members')
    .select('team_id, role')
    .eq('user_id', userId);

  if (error) {
    if (isMissingRelationError(error)) return {};
    throw formatCollaborationError(error, 'Unable to load team roles.');
  }

  const map: Record<string, CollaborationRole> = {};
  for (const row of (data ?? []) as Array<{ team_id: string; role: CollaborationRole }>) {
    map[row.team_id] = row.role;
  }
  return map;
}

export async function createCollaborationTeam(input: SaveTeamInput): Promise<CollaborationTeamRow> {
  const validation = validateTeamInput(input);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid team details.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('collaboration_teams')
    .insert({
      owner_id: userId,
      name: input.name.trim(),
      description: input.description.trim() || null,
      course_code: input.course_code.trim() || null,
      is_archived: false,
    })
    .select(TEAM_COLUMNS)
    .single();

  if (error) throw formatCollaborationError(error, 'Unable to create team.');
  return data as CollaborationTeamRow;
}

export async function updateCollaborationTeam(
  teamId: string,
  input: SaveTeamInput
): Promise<CollaborationTeamRow> {
  const validation = validateTeamInput(input);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid team details.');
  }

  const { supabase } = await getAuthenticatedContext();
  const payload: {
    name: string;
    description: string | null;
    course_code: string | null;
    is_archived?: boolean;
  } = {
    name: input.name.trim(),
    description: input.description.trim() || null,
    course_code: input.course_code.trim() || null,
  };
  if (typeof input.is_archived === 'boolean') {
    payload.is_archived = input.is_archived;
  }

  const { data, error } = await supabase
    .from('collaboration_teams')
    .update(payload)
    .eq('id', teamId)
    .select(TEAM_COLUMNS)
    .single();

  if (error) throw formatCollaborationError(error, 'Unable to update team.');
  return data as CollaborationTeamRow;
}

export async function deleteCollaborationTeam(teamId: string): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.from('collaboration_teams').delete().eq('id', teamId);
  if (error) throw formatCollaborationError(error, 'Unable to delete team.');
}

export async function fetchTeamMemberProfiles(teamId: string): Promise<TeamMemberProfile[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase.rpc('get_team_member_profiles', { p_team_id: teamId });
  if (error) throw formatCollaborationError(error, 'Unable to load team members.');
  return (data ?? []) as TeamMemberProfile[];
}

export async function fetchTeamSharedStudyProgress(
  teamId: string
): Promise<TeamSharedStudyProgress[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase.rpc('get_team_shared_study_progress', {
    p_team_id: teamId,
  });
  if (error) throw formatCollaborationError(error, 'Unable to load shared study progress.');
  return (data ?? []) as TeamSharedStudyProgress[];
}

export async function fetchTeamInvitations(
  teamId: string
): Promise<CollaborationTeamInvitationRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('collaboration_team_invitations')
    .select(INVITATION_COLUMNS)
    .eq('team_id', teamId)
    .order('created_at', { ascending: false });

  if (error) throw formatCollaborationError(error, 'Unable to load team invitations.');
  return (data ?? []) as CollaborationTeamInvitationRow[];
}

export async function fetchTeamActivity(teamId: string): Promise<CollaborationTeamActivityRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('collaboration_team_activity')
    .select(ACTIVITY_COLUMNS)
    .eq('team_id', teamId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) throw formatCollaborationError(error, 'Unable to load team activity.');
  return (data ?? []) as CollaborationTeamActivityRow[];
}

export async function fetchIncomingInvitations(): Promise<IncomingTeamInvitation[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase.rpc('get_my_pending_invitations');
  if (error) throw formatCollaborationError(error, 'Unable to load pending invitations.');
  return (data ?? []) as IncomingTeamInvitation[];
}

export async function inviteStudentByEmail(
  teamId: string,
  inviteeEmail: string,
  message?: string,
  role: CollaborationInvitableRole = 'member'
): Promise<void> {
  const validation = validateInvitationEmail(inviteeEmail, message);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid invitation email.');
  }

  const { supabase } = await getAuthenticatedContext();
  const normalizedEmail = inviteeEmail.trim().toLowerCase();
  const normalizedMessage = message?.trim() || null;

  const { error } = await supabase.rpc('create_team_invitation', {
    p_team_id: teamId,
    p_invited_email: normalizedEmail,
    p_message: normalizedMessage,
    p_role: role,
  });

  if (error) {
    const code = (error as { code?: string }).code;
    const msg = String((error as { message?: string }).message ?? '').toLowerCase();
    // Graceful compatibility if the 4-arg RPC from 0009_collaboration_hub_upgrade.sql hasn't been applied yet and role is 'member'.
    if (role === 'member' && (code === 'PGRST202' || code === '42883' || msg.includes('p_role'))) {
      const fallback = await supabase.rpc('create_team_invitation', {
        p_team_id: teamId,
        p_invited_email: normalizedEmail,
        p_message: normalizedMessage,
      });
      if (!fallback.error) return;
      throw formatCollaborationError(fallback.error, 'Unable to send invitation.');
    }
    throw formatCollaborationError(error, 'Unable to send invitation.');
  }
}

export async function respondToTeamInvitation(
  invitationId: string,
  decision: 'accept' | 'reject'
): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.rpc('respond_team_invitation', {
    p_invitation_id: invitationId,
    p_decision: decision,
  });
  if (error) {
    throw formatCollaborationError(
      error,
      decision === 'accept' ? 'Unable to accept invitation.' : 'Unable to decline invitation.'
    );
  }
}

export async function revokeTeamInvitation(invitationId: string): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.rpc('revoke_team_invitation', {
    p_invitation_id: invitationId,
  });
  if (error) throw formatCollaborationError(error, 'Unable to revoke invitation.');
}

export async function removeTeamMember(teamId: string, memberUserId: string): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.rpc('remove_team_member', {
    p_team_id: teamId,
    p_member_user_id: memberUserId,
  });
  if (error) throw formatCollaborationError(error, 'Unable to remove team member.');
}

export async function updateTeamMemberRole(
  teamId: string,
  memberUserId: string,
  newRole: CollaborationInvitableRole
): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.rpc('update_team_member_role', {
    p_team_id: teamId,
    p_member_user_id: memberUserId,
    p_new_role: newRole,
  });
  if (error) {
    if (isMissingRelationError(error)) {
      throw new Error(
        'Team leader role support is not applied yet. Run migration 0009_collaboration_hub_upgrade.sql in Supabase first.'
      );
    }
    throw formatCollaborationError(error, 'Unable to update member role.');
  }
}

export async function leaveCollaborationTeam(teamId: string): Promise<void> {
  const { supabase } = await getAuthenticatedContext();
  const { error } = await supabase.rpc('leave_collaboration_team', { p_team_id: teamId });
  if (error) throw formatCollaborationError(error, 'Unable to leave team.');
}

export async function fetchActiveTeamsCount(): Promise<number> {
  const { supabase } = await getAuthenticatedContext();
  const { count, error } = await supabase
    .from('collaboration_teams')
    .select('id', { count: 'exact', head: true })
    .eq('is_archived', false);

  if (error) {
    if (isMissingRelationError(error)) return 0;
    throw formatCollaborationError(error, 'Unable to count active teams.');
  }
  return count ?? 0;
}
