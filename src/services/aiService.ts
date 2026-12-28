export interface AIStatusResponse {
  configured: boolean;
  authConfigured: boolean;
  model: string | null;
  reachable: boolean;
  error?: string;
}

export async function getAIStatus(): Promise<AIStatusResponse> {
  try {
    const response = await fetch('/api/ai/status', { cache: 'no-store' });
    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      let serverError = '';
      if (contentType.includes('application/json')) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        serverError = typeof body.error === 'string' ? body.error : '';
      }
      return {
        configured: false,
        authConfigured: false,
        model: null,
        reachable: false,
        error:
          serverError ||
          `The AI status endpoint (/api/ai/status) returned HTTP ${response.status}. Confirm the serverless API routes are deployed.`,
      };
    }

    if (!contentType.includes('application/json')) {
      return {
        configured: false,
        authConfigured: false,
        model: null,
        reachable: false,
        error:
          'The AI status endpoint (/api/ai/status) returned an unexpected non-JSON response. Confirm API routes are not rewritten to index.html.',
      };
    }

    const data = (await response.json()) as Partial<AIStatusResponse>;
    return {
      configured: Boolean(data.configured),
      authConfigured: Boolean(data.authConfigured),
      model: typeof data.model === 'string' ? data.model : null,
      reachable: true,
    };
  } catch {
    return {
      configured: false,
      authConfigured: false,
      model: null,
      reachable: false,
      error: 'Unable to reach the AI backend (/api/ai/status). Check your network or deployment.',
    };
  }
}

export async function askAssistant(prompt: string, accessToken: string): Promise<string> {
  const response = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ prompt }),
  });

  const payload = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };

  if (!response.ok) {
    throw new Error(
      payload.error ||
        `Unable to get a response from the AI Assistant (HTTP ${response.status}).`,
    );
  }

  if (!payload.reply) {
    throw new Error('The assistant did not return a message. Please try again.');
  }

  return payload.reply;
}

export type ProgrammingHelpMode = 'hint' | 'explain' | 'review';

export interface ProgrammingHelpRequest {
  mode: ProgrammingHelpMode;
  language: string;
  problemTitle: string;
  problemDescription: string;
  code: string;
}

export async function askProgrammingHelp(
  input: ProgrammingHelpRequest,
  accessToken: string,
): Promise<string> {
  const response = await fetch('/api/ai/programming-help', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };

  if (!response.ok) {
    throw new Error(
      payload.error || `Unable to get programming guidance right now (HTTP ${response.status}).`,
    );
  }

  if (!payload.reply) {
    throw new Error('The assistant did not return guidance. Please try again.');
  }

  return payload.reply;
}

