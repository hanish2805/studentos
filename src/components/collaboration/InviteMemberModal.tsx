import { useEffect, useState, type FormEvent } from 'react';
import { Mail, X } from 'lucide-react';
import { TEAM_LIMITS, validateInvitationEmail } from './collaborationUtils';
import type { CollaborationInvitableRole } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';

interface InviteMemberModalProps {
  open: boolean;
  teamName: string;
  canAssignLeader?: boolean;
  sending: boolean;
  onClose: () => void;
  onInvite: (email: string, message?: string, role?: CollaborationInvitableRole) => Promise<void>;
}

export function InviteMemberModal({
  open,
  teamName,
  canAssignLeader = false,
  sending,
  onClose,
  onInvite,
}: InviteMemberModalProps) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [role, setRole] = useState<CollaborationInvitableRole>('member');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEmail('');
    setMessage('');
    setRole('member');
    setError(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateInvitationEmail(email, message);
    if (!validation.valid) {
      setError(validation.error ?? 'Please enter a valid email.');
      return;
    }

    setError(null);
    try {
      await onInvite(
        email.trim().toLowerCase(),
        message.trim() || undefined,
        canAssignLeader ? role : 'member'
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send invitation.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-slate-500" />
            <h2 id="invite-modal-title" className="text-lg font-semibold text-slate-950 dark:text-white">
              Add / Invite Member
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Invite a classmate to join <span className="font-medium text-slate-900 dark:text-white">{teamName}</span>. They can accept or decline securely from their Collaboration Hub once signed in with that email.
          </p>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <div>
            <label
              htmlFor="invitee-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Student email <span className="text-red-500">*</span>
            </label>
            <input
              id="invitee-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="classmate@university.edu"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          {canAssignLeader && (
            <div>
              <label
                htmlFor="invitee-role"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Team role
              </label>
              <select
                id="invitee-role"
                value={role}
                onChange={(e) => setRole(e.target.value as CollaborationInvitableRole)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
              >
                <option value="member">Member — View progress, activity, and team details</option>
                <option value="leader">Leader — Also invite and manage regular members</option>
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="invitee-message"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Optional note
            </label>
            <textarea
              id="invitee-message"
              rows={3}
              maxLength={TEAM_LIMITS.inviteMessageMax}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g., Join our sprint board for the final presentation."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              {sending ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
