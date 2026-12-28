import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Send } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { askAssistant, getAIStatus, type AIStatusResponse } from '../../services/aiService';

interface Exchange {
  id: string;
  prompt: string;
  reply: string;
}

export function AssistantPage() {
  useDocumentTitle('AI Assistant');
  const { session } = useAuth();
  const location = useLocation();
  const initialPrompt =
    typeof (location.state as { initialPrompt?: unknown } | null)?.initialPrompt === 'string'
      ? (location.state as { initialPrompt: string }).initialPrompt
      : '';

  const [status, setStatus] = useState<AIStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);

  useEffect(() => {
    let active = true;
    getAIStatus()
      .then((result) => {
        if (active) setStatus(result);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const canSend = Boolean(
    status?.reachable && status?.configured && status?.authConfigured && session?.access_token,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Please enter a study question before submitting.');
      return;
    }
    if (!session?.access_token) {
      setError('Your active session is required to contact the AI Assistant.');
      return;
    }

    setSubmitting(true);
    try {
      const reply = await askAssistant(trimmed, session.access_token);
      setExchanges((prev) => [
        ...prev,
        { id: `${Date.now()}`, prompt: trimmed, reply },
      ]);
      setPrompt('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to complete your request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell title="AI Assistant">
      <div className="max-w-3xl space-y-6">
        <section className="space-y-2">
          <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
            Initial interface
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            StudentOS AI Assistant
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Requests run strictly through the StudentOS backend server and verify your authenticated session before contacting the Gemini API. No API keys are exposed in the browser.
          </p>
        </section>

        {!statusLoading && status && !status.reachable && (
          <AlertBanner variant="error" title="AI backend unavailable">
            <p>{status.error || 'Unable to reach the AI backend endpoint.'}</p>
          </AlertBanner>
        )}

        {!statusLoading && status?.reachable && !status.configured && (
          <AlertBanner variant="info" title="AI backend not configured yet">
            <p>
              To activate live responses, configure <code className="font-mono text-xs">GEMINI_API_KEY</code> on the server side in your deployment environment variables (or Settings &gt; Secrets panel).
            </p>
          </AlertBanner>
        )}

        {!statusLoading && status?.reachable && status.configured && !status.authConfigured && (
          <AlertBanner variant="warning" title="Session verification pending">
            <p>
              Connect Supabase on the server environment so your signed-in session can be verified before calling the assistant.
            </p>
          </AlertBanner>
        )}

        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        {/* Conversation history (session-only, zero fabricated messages) */}
        <div className="space-y-4">
          {exchanges.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No questions asked in this session yet
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {canSend
                  ? 'Ask a coursework question below to test your live server-side Gemini connection.'
                  : 'Once backend AI and Supabase authentication are configured, live responses will appear here.'}
              </p>
            </div>
          ) : (
            exchanges.map((item) => (
              <article
                key={item.id}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Your question
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                    {item.prompt}
                  </p>
                </div>
                <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    Assistant response
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {item.reply}
                  </p>
                </div>
              </article>
            ))
          )}
        </div>

        {/* Prompt form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <label
            htmlFor="assistant-prompt"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Ask a study question
          </label>
          <textarea
            id="assistant-prompt"
            rows={4}
            maxLength={4000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={submitting || !canSend}
            placeholder="Example: Explain the difference between processes and threads in operating systems."
            className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-900/60"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {prompt.length} / 4000
            </span>
            <button
              type="submit"
              disabled={submitting || !canSend || !prompt.trim()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'Thinking...' : 'Send question'}</span>
            </button>
          </div>
        </form>
      </div>
    </DashboardShell>
  );
}
