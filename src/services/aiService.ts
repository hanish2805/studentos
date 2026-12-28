export interface AIStatusResponse {
  configured: boolean;
  authConfigured: boolean;
  model: string | null;
}

export async function getAIStatus(): Promise<AIStatusResponse> {
  try {
    const response = await fetch('/api/ai/status');
    if (!response.ok) {
      return { configured: false, authConfigured: false, model: null };
    }
    const data = (await response.json()) as Partial<AIStatusResponse>;
    return {
      configured: Boolean(data.configured),
      authConfigured: Boolean(data.authConfigured),
      model: typeof data.model === 'string' ? data.model : null,
    };
  } catch {
    return { configured: false, authConfigured: false, model: null };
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
    throw new Error(payload.error || 'Unable to get a response from the AI Assistant.');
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
  accessToken: string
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
    throw new Error(payload.error || 'Unable to get programming guidance right now.');
  }

  if (!payload.reply) {
    throw new Error('The assistant did not return guidance. Please try again.');
  }

  return payload.reply;
}

