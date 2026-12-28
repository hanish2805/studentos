import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type { AcademicGroupInput } from '../../services/academicService';
import type { AcademicGroupRow, AcademicGroupType } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { GROUP_TYPE_OPTIONS } from './constants';

interface GroupModalProps {
  open: boolean;
  editingGroup: AcademicGroupRow | null;
  defaultSortOrder: number;
  onSave: (input: AcademicGroupInput) => Promise<void>;
  onClose: () => void;
}

export function GroupModal({
  open,
  editingGroup,
  defaultSortOrder,
  onSave,
  onClose,
}: GroupModalProps) {
  const [name, setName] = useState('');
  const [groupType, setGroupType] = useState<AcademicGroupType>('semester');
  const [academicYear, setAcademicYear] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingGroup) {
      setName(editingGroup.name);
      setGroupType(editingGroup.group_type);
      setAcademicYear(editingGroup.academic_year || '');
      setDescription(editingGroup.description || '');
      setSortOrder(String(editingGroup.sort_order));
    } else {
      setName('');
      setGroupType('semester');
      setAcademicYear('');
      setDescription('');
      setSortOrder(String(defaultSortOrder));
    }
  }, [open, editingGroup, defaultSortOrder]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a group name.');
      return;
    }
    if (trimmedName.length > 120) {
      setError('Group name must be 120 characters or fewer.');
      return;
    }
    if (academicYear.trim().length > 32) {
      setError('Academic year must be 32 characters or fewer.');
      return;
    }
    if (description.trim().length > 500) {
      setError('Description must be 500 characters or fewer.');
      return;
    }

    const parsedOrder = Number(sortOrder);
    if (!Number.isFinite(parsedOrder) || parsedOrder < 0) {
      setError('Display order must be 0 or a positive number.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: trimmedName,
        group_type: groupType,
        academic_year: academicYear.trim(),
        description: description.trim(),
        sort_order: Math.floor(parsedOrder),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save group right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2
              id="group-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {editingGroup ? 'Edit academic group' : 'New academic group'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Organize subjects by semester, academic year, term, category, or a custom label.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <div className="space-y-1.5">
            <label
              htmlFor="group-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Group name <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="group-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Semester 1 or Core Computer Science"
              className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="group-type"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Group type
              </label>
              <select
                id="group-type"
                value={groupType}
                onChange={(e) => setGroupType(e.target.value as AcademicGroupType)}
                className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {GROUP_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="group-year"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Academic year <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="group-year"
                type="text"
                maxLength={32}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="e.g. 2026-2027"
                className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="group-description"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Description <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="group-description"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional notes about this term or category"
              className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="space-y-1.5 sm:w-40">
            <label
              htmlFor="group-sort-order"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Display order
            </label>
            <input
              id="group-sort-order"
              type="number"
              min={0}
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving...' : editingGroup ? 'Save group' : 'Create group'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
