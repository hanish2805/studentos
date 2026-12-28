import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { TEAM_LIMITS, validateTeamInput } from './collaborationUtils';
import type { CollaborationTeamRow } from '../../types/database';
import type { SaveTeamInput } from '../../services/collaborationService';
import { AlertBanner } from '../common/AlertBanner';

interface TeamFormModalProps {
  open: boolean;
  initialTeam?: CollaborationTeamRow | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: SaveTeamInput) => Promise<void>;
}

export function TeamFormModal({
  open,
  initialTeam,
  saving,
  onClose,
  onSubmit,
}: TeamFormModalProps) {
  const [name, setName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [description, setDescription] = useState('');
  const [isArchived, setIsArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialTeam?.name ?? '');
    setCourseCode(initialTeam?.course_code ?? '');
    setDescription(initialTeam?.description ?? '');
    setIsArchived(initialTeam?.is_archived ?? false);
    setError(null);
  }, [open, initialTeam]);

  if (!open) return null;

  const isEditing = Boolean(initialTeam);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateTeamInput({ name, course_code: courseCode, description });
    if (!validation.valid) {
      setError(validation.error ?? 'Please check the team details.');
      return;
    }

    setError(null);
    try {
      await onSubmit({
        name,
        course_code: courseCode,
        description,
        is_archived: isEditing ? isArchived : false,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save team.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 id="team-modal-title" className="text-lg font-semibold text-slate-950 dark:text-white">
            {isEditing ? 'Edit Team' : 'Create Collaboration Team'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <div>
            <label
              htmlFor="team-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Team name <span className="text-red-500">*</span>
            </label>
            <input
              id="team-name"
              type="text"
              required
              maxLength={TEAM_LIMITS.nameMax}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Operating Systems Lab Group"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="team-course-code"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Course code (optional)
            </label>
            <input
              id="team-course-code"
              type="text"
              maxLength={TEAM_LIMITS.courseCodeMax}
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="e.g., CS-301"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="team-description"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Description (optional)
            </label>
            <textarea
              id="team-description"
              rows={3}
              maxLength={TEAM_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline project goals, deliverables, or weekly study cadence."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          {isEditing && (
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isArchived}
                onChange={(e) => setIsArchived(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 dark:border-slate-700"
              />
              Archive this team (read-only reference)
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Team'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
