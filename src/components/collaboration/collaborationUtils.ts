import type {
  CollaborationActivityEventType,
  CollaborationInvitationStatus,
  CollaborationRole,
  CollaborationTeamRow,
  TeamSharedStudyProgress,
} from '../../types/database';

export const TEAM_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  descriptionMax: 1000,
  courseCodeMax: 40,
  inviteMessageMax: 500,
} as const;

export interface TeamFormValidationResult {
  valid: boolean;
  error?: string;
}

export function validateTeamInput(input: {
  name: string;
  description?: string;
  course_code?: string;
}): TeamFormValidationResult {
  const name = input.name.trim();
  if (name.length < TEAM_LIMITS.nameMin) {
    return { valid: false, error: 'Team name must be at least 2 characters.' };
  }
  if (name.length > TEAM_LIMITS.nameMax) {
    return { valid: false, error: `Team name must be ${TEAM_LIMITS.nameMax} characters or fewer.` };
  }
  if (input.description && input.description.length > TEAM_LIMITS.descriptionMax) {
    return {
      valid: false,
      error: `Description must be ${TEAM_LIMITS.descriptionMax} characters or fewer.`,
    };
  }
  if (input.course_code && input.course_code.length > TEAM_LIMITS.courseCodeMax) {
    return {
      valid: false,
      error: `Course code must be ${TEAM_LIMITS.courseCodeMax} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function validateInvitationEmail(email: string, message?: string): TeamFormValidationResult {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length < 5 || normalized.length > 254) {
    return { valid: false, error: 'Please enter a valid student email address.' };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
    return { valid: false, error: 'Please enter a valid email format (e.g., alex@university.edu).' };
  }
  if (message && message.length > TEAM_LIMITS.inviteMessageMax) {
    return {
      valid: false,
      error: `Invitation note must be ${TEAM_LIMITS.inviteMessageMax} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function computeTeamProgressTotals(progress: TeamSharedStudyProgress[]) {
  const totalStudyMinutes = progress.reduce((sum, m) => sum + Math.max(0, m.total_study_minutes || 0), 0);
  const totalCompletedSessions = progress.reduce((sum, m) => sum + Math.max(0, m.completed_sessions || 0), 0);
  const totalCompletedTopics = progress.reduce((sum, m) => sum + Math.max(0, m.completed_topics || 0), 0);
  const totalRevisions = progress.reduce((sum, m) => sum + Math.max(0, m.total_revisions || 0), 0);
  const avgCompletionPercent =
    progress.length > 0
      ? Math.round(
          progress.reduce((sum, m) => sum + Math.min(100, Math.max(0, Number(m.completion_percent) || 0)), 0) /
            progress.length
        )
      : 0;

  return {
    memberCount: progress.length,
    totalStudyMinutes,
    totalCompletedSessions,
    totalCompletedTopics,
    totalRevisions,
    avgCompletionPercent,
  };
}

export function formatMinutesCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes || 0));
  if (safe < 60) return `${safe}m`;
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function getInvitationStatusLabel(status: CollaborationInvitationStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'accepted':
      return 'Accepted';
    case 'declined':
    case 'rejected':
      return 'Declined';
    case 'revoked':
      return 'Revoked';
    case 'expired':
      return 'Expired';
    default:
      return status;
  }
}

export function getRoleLabel(role: CollaborationRole): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'leader':
      return 'Leader';
    default:
      return 'Member';
  }
}

export function getRoleBadgeStyle(role: CollaborationRole): string {
  switch (role) {
    case 'owner':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
    case 'leader':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function canManageInvitations(role: CollaborationRole): boolean {
  return role === 'owner' || role === 'leader';
}

export function canRemoveTeamMember(
  actorRole: CollaborationRole,
  targetRole: CollaborationRole
): boolean {
  if (targetRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  if (actorRole === 'leader') return targetRole === 'member';
  return false;
}

export function canRevokeTeamInvitation(
  actorRole: CollaborationRole,
  invitedRole: CollaborationRole
): boolean {
  if (actorRole === 'owner') return true;
  if (actorRole === 'leader') return invitedRole === 'member';
  return false;
}

export function getActivityEventLabel(eventType: CollaborationActivityEventType): string {
  switch (eventType) {
    case 'team_created':
      return 'Team created';
    case 'team_updated':
      return 'Team updated';
    case 'member_invited':
      return 'Invitation sent';
    case 'member_joined':
      return 'Member joined';
    case 'member_removed':
      return 'Member removed';
    case 'member_left':
      return 'Member left';
    case 'member_role_updated':
      return 'Role updated';
    case 'invitation_declined':
    case 'invitation_rejected':
      return 'Invitation declined';
    case 'invitation_revoked':
      return 'Invitation revoked';
    default:
      return 'Update';
  }
}

export function formatRelativeTimestamp(iso: string, now: Date = new Date()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.round((now.getTime() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sortTeams(teams: CollaborationTeamRow[]): CollaborationTeamRow[] {
  return [...teams].sort((a, b) => {
    if (a.is_archived !== b.is_archived) return a.is_archived ? 1 : -1;
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });
}

export function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const msg = String((error as { message?: string }).message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}
