import { useMemo, useState, type FormEvent } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { SyntaxCodeBlock } from './SyntaxCodeBlock';
import type { CodeSnippetRow, ProgrammingCatalogLanguageRow } from '../../types/database';
import type { SaveSnippetInput } from '../../services/programmingService';
import { AlertBanner } from '../common/AlertBanner';

interface SnippetsTabProps {
  languages: ProgrammingCatalogLanguageRow[];
  snippets: CodeSnippetRow[];
  onCreateSnippet: (input: SaveSnippetInput) => Promise<void>;
  onDeleteSnippet: (snippetId: string) => Promise<void>;
}

export function SnippetsTab({
  languages,
  snippets,
  onCreateSnippet,
  onDeleteSnippet,
}: SnippetsTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [catalogLanguageId, setCatalogLanguageId] = useState(languages[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const langMap = useMemo(() => new Map(languages.map((l) => [l.id, l])), [languages]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onCreateSnippet({
        title,
        description,
        code,
        catalog_language_id: catalogLanguageId || null,
        tagsRaw,
      });
      setTitle('');
      setDescription('');
      setTagsRaw('');
      setCode('');
      setShowForm(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save snippet.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">
            Saved Code Snippets
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Personal reusable templates and reference solutions linked to your coursework.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? 'Close Form' : 'New Snippet'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Snippet title"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <select
              value={catalogLanguageId}
              onChange={(e) => setCatalogLanguageId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="">General</option>
              {languages.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note (optional)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Tags (comma-separated, e.g. arrays, midterm)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <textarea
            required
            rows={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Paste your code snippet..."
            className="w-full rounded-lg border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none dark:border-slate-700"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
            >
              {saving ? 'Saving...' : 'Save Snippet'}
            </button>
          </div>
        </form>
      )}

      {snippets.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Code2 className="h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
            No snippets saved yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Save useful code examples from Learning Topics or draft solutions from Practice Problems.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {snippets.map((snippet) => {
            const lang = snippet.catalog_language_id
              ? langMap.get(snippet.catalog_language_id)
              : undefined;
            const languageLabel =
              lang?.name ?? (snippet.language_id ? 'Personal Language' : 'Code');
            return (
              <div
                key={snippet.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                      {snippet.title}
                    </h3>
                    {snippet.description && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {snippet.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === snippet.id}
                    onClick={async () => {
                      setDeletingId(snippet.id);
                      try {
                        await onDeleteSnippet(snippet.id);
                      } finally {
                        setDeletingId(null);
                      }
                    }}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    aria-label={`Delete ${snippet.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <SyntaxCodeBlock
                  code={snippet.code}
                  languageSlug={lang?.slug ?? 'javascript'}
                  title={languageLabel}
                  maxHeightClass="max-h-56"
                />

                {snippet.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {snippet.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
