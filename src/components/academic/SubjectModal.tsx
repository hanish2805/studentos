import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import type { SubjectInput } from '../../services/academicService';
import type { AcademicGroupRow, SubjectRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { getGroupTypeLabel, SUBJECT_COLOR_SWATCHES } from './constants';

interface SubjectModalProps {
  open: boolean;
  editingSubject: SubjectRow | null;
  groups: AcademicGroupRow[];
  defaultGroupId?: string | null;
  onSave: (input: SubjectInput) => Promise<void>;
  onClose: () => void;
}

export function SubjectModal({
  open,
  editingSubject,
  groups,
  defaultGroupId = null,
  onSave,
  onClose,
}: SubjectModalProps) {
  const [name, setName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [description, setDescription] = useState('');
  const [groupId, setGroupId] = useState<string>('');
  const [color, setColor] = useState<string | null>(SUBJECT_COLOR_SWATCHES[0].hex);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingSubject) {
      setName(editingSubject.name);
      setSubjectCode(editingSubject.subject_code || '');
      setInstructorName(editingSubject.instructor_name || '');
      setDescription(editingSubject.description || '');
      setGroupId(editingSubject.group_id || '');
      setColor(editingSubject.color);
    } else {
      setName('');
      setSubjectCode('');
      setInstructorName('');
      setDescription('');
      setGroupId(defaultGroupId || '');
      setColor(SUBJECT_COLOR_SWATCHES[0].hex);
    }
  }, [open, editingSubject, defaultGroupId]);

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
      setError('Please enter a subject name.');
      return;
    }
    if (trimmedName.length > 120) {
      setError('Subject name must be 120 characters or fewer.');
      return;
    }
    if (subjectCode.trim().length > 32) {
      setError('Subject code must be 32 characters or fewer.');
      return;
    }
    if (instructorName.trim().length > 120) {
      setError('Instructor name must be 120 characters or fewer.');
      return;
    }
    if (description.trim().length > 1000) {
      setError('Description must be 1,000 characters or fewer.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: trimmedName,
        subject_code: subjectCode.trim(),
        instructor_name: instructorName.trim(),
        description: description.trim(),
        group_id: groupId || null,
        color,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save subject right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-modal-title"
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
              id="subject-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {editingSubject ? 'Edit subject' : 'Add subject'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {editingSubject
                ? 'Update subject details, color, or move it to another academic group.'
                : 'Add a course or subject with or without an academic group.'}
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
              htmlFor="subject-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Subject name <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="subject-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Data Structures & Algorithms"
              className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="subject-code"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Subject code <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="subject-code"
                type="text"
                maxLength={32}
                value={subjectCode}
                onChange={(e) => setSubjectCode(e.target.value)}
                placeholder="e.g. CS201"
                className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="subject-group"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Academic group <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <select
                id="subject-group"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500 dark:focus:ring-blue-500/25"
              >
                <option value="">No group</option>
                {groupId && !groups.some((g) => g.id === groupId) && (
                  <option value={groupId}>Unavailable group (choose another or None)</option>
                )}
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({getGroupTypeLabel(g.group_type)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="subject-instructor"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Instructor <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input
              id="subject-instructor"
              type="text"
              maxLength={120}
              value={instructorName}
              onChange={(e) => setInstructorName(e.target.value)}
              placeholder="e.g. Dr. Patel"
              className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="subject-description"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Description <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="subject-description"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus highlights, lecture times, or personal notes"
              className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
              Subject color
            </span>
            <div role="radiogroup" aria-label="Subject color" className="flex flex-wrap items-center gap-2">
              {SUBJECT_COLOR_SWATCHES.map((swatch) => {
                const selected = color?.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={swatch.label}
                    title={swatch.label}
                    onClick={() => setColor(swatch.hex)}
                    style={{ backgroundColor: swatch.hex }}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      selected ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                );
              })}
              <button
                type="button"
                role="radio"
                aria-checked={color === null}
                onClick={() => setColor(null)}
                className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  color === null
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                None
              </button>
            </div>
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
              <span>{saving ? 'Saving...' : editingSubject ? 'Save changes' : 'Add subject'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
