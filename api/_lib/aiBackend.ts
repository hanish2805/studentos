import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const GEMINI_MODEL = 'gemini-helium';
const MAX_JSON_BODY_BYTES = 64 * 1024;
const ALLOWED_PROGRAMMING_MODES = new Set(['hint', 'explain', 'review']);

export interface MinimalRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface MinimalResponse {
  statusCode: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  end: (chunk?: string) => unknown;
  status?: (code: number) => MinimalResponse;
  json?: (payload: unknown) => unknown;
}

export interface AIStatusPayload {
  configured: boolean;
  authConfigured: boolean;
  model: string | null;
}

function normalizeEnvValue(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isConfiguredValue(value: string): boolean {
  if (!value) return false;
  return (
    !value.includes('MY_GEMINI_API_KEY') &&
    !value.includes('YOUR_PROJECT_REF') &&
    !value.includes('YOUR_SUPABASE_ANON_KEY')
  );
}

function isValidSupabaseUrl(value: string): boolean {
  if (!isConfiguredValue(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidSupabaseAnonKey(value: string): boolean {
  if (!isConfiguredValue(value)) return false;
  if (value.startsWith('sb_secret_')) return false;
  return value.length > 20;
}

let cachedGeminiKey = '';
let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = normalizeEnvValue(process.env.GEMINI_API_KEY);
  if (!isConfiguredValue(apiKey)) {
    cachedGeminiKey = '';
    cachedGeminiClient = null;
    return null;
  }

  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  return cachedGeminiClient;
}

let cachedSupabaseSignature = '';
let cachedSupabaseVerifier: SupabaseClient | null = null;

function getSupabaseAuthVerifier(): SupabaseClient | null {
  const supabaseUrl = normalizeEnvValue(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const supabaseAnonKey = normalizeEnvValue(
    process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
  );

  if (!isValidSupabaseUrl(supabaseUrl) || !isValidSupabaseAnonKey(supabaseAnonKey)) {
    cachedSupabaseSignature = '';
    cachedSupabaseVerifier = null;
    return null;
  }

  const signature = `${supabaseUrl}::${supabaseAnonKey}`;
  if (!cachedSupabaseVerifier || cachedSupabaseSignature !== signature) {
    cachedSupabaseSignature = signature;
    cachedSupabaseVerifier = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedSupabaseVerifier;
}

function sendJson(res: MinimalResponse, statusCode: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(statusCode);
    if (typeof target.json === 'function') {
      target.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function sendMethodNotAllowed(res: MinimalResponse, allowed: string): void {
  res.setHeader('Allow', allowed);
  sendJson(res, 405, { error: `Method not allowed. Use ${allowed}.` });
}

function getHeaderValue(req: MinimalRequest, headerName: string): string | undefined {
  const direct = req.headers[headerName];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && direct.length > 0) return direct[0];

  const lower = headerName.toLowerCase();
  for (const [key, value] of Object.entries(req.headers)) {
    if (key.toLowerCase() === lower) {
      if (typeof value === 'string') return value;
      if (Array.isArray(value) && value.length > 0) return value[0];
    }
  }
  return undefined;
}

async function readJsonBody(req: MinimalRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }

  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    if (!trimmed) return {};
    const parsed = JSON.parse(trimmed) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }

  if (req.body === undefined && typeof req.on === 'function') {
    const raw = await new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;

      req.on?.('data', (chunk: unknown) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        totalBytes += buffer.length;
        if (totalBytes > MAX_JSON_BODY_BYTES) {
          reject(new Error('PAYLOAD_TOO_LARGE'));
          return;
        }
        chunks.push(buffer);
      });

      req.on?.('end', () => {
        resolve(Buffer.concat(chunks).toString('utf8'));
      });

      req.on?.('error', (err: unknown) => {
        reject(err);
      });
    });

    const trimmed = raw.trim();
    if (!trimmed) return {};
    const parsed = JSON.parse(trimmed) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }

  return {};
}

async function verifyAuthenticatedRequest(
  req: MinimalRequest,
  res: MinimalResponse,
  featureLabel: string,
): Promise<boolean> {
  const supabaseAuthVerifier = getSupabaseAuthVerifier();
  if (!supabaseAuthVerifier) {
    sendJson(res, 503, {
      error: `Session verification is not configured on the server. Ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or SUPABASE_URL and SUPABASE_ANON_KEY) are set to use ${featureLabel}.`,
    });
    return false;
  }

  const authHeader = getHeaderValue(req, 'authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendJson(res, 401, { error: `Sign in is required to use ${featureLabel}.` });
    return false;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    sendJson(res, 401, { error: 'Missing authentication token.' });
    return false;
  }

  try {
    const { data, error } = await supabaseAuthVerifier.auth.getUser(token);
    if (error || !data.user) {
      sendJson(res, 401, { error: 'Your session has expired. Please sign in again.' });
      return false;
    }
    return true;
  } catch {
    sendJson(res, 401, { error: 'Unable to verify your session right now.' });
    return false;
  }
}

function handleGeminiError(res: MinimalResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : '';
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;

  console.error('[StudentOS AI] Gemini request failed:', {
    status: status ?? null,
    name: err instanceof Error ? err.name : 'UnknownError',
  });

  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    status === 401 ||
    status === 403
  ) {
    sendJson(res, 503, {
      error:
        'The server GEMINI_API_KEY could not be verified by the Gemini API. Confirm the key in your server environment variables and redeploy.',
    });
    return;
  }

  if (message.includes('RESOURCE_EXHAUSTED') || status === 429 || message.includes('429')) {
    sendJson(res, 429, {
      error: 'Gemini rate limit reached. Please wait a moment and try again.',
    });
    return;
  }

  if (message.includes('NOT_FOUND') || status === 404) {
    sendJson(res, 502, {
      error: `The configured Gemini model (${GEMINI_MODEL}) was not found or is unavailable for this API key.`,
    });
    return;
  }

  sendJson(res, 502, {
    error: 'Unable to reach the AI service right now. Please try again shortly.',
  });
}

export function getAIStatusPayload(): AIStatusPayload {
  const configured = Boolean(getGeminiClient());
  const authConfigured = Boolean(getSupabaseAuthVerifier());
  return {
    configured,
    authConfigured,
    model: configured ? GEMINI_MODEL : null,
  };
}

export function handleHealthRequest(req: MinimalRequest, res: MinimalResponse): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendMethodNotAllowed(res, 'GET');
    return;
  }
  sendJson(res, 200, { status: 'ok' });
}

export function handleAIStatusRequest(req: MinimalRequest, res: MinimalResponse): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendMethodNotAllowed(res, 'GET');
    return;
  }
  sendJson(res, 200, getAIStatusPayload());
}

export async function handleAIAssistantRequest(
  req: MinimalRequest,
  res: MinimalResponse,
): Promise<void> {
  if (req.method && req.method !== 'POST') {
    sendMethodNotAllowed(res, 'POST');
    return;
  }

  const geminiClient = getGeminiClient();
  if (!geminiClient) {
    sendJson(res, 503, {
      error:
        'GEMINI_API_KEY is not configured on the server. Add it to your server environment variables and redeploy.',
    });
    return;
  }

  const authorized = await verifyAuthenticatedRequest(req, res, 'the AI Assistant');
  if (!authorized) return;

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request payload is too large.' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    sendJson(res, 400, { error: 'Please enter a question before submitting.' });
    return;
  }
  if (prompt.length > 4000) {
    sendJson(res, 400, { error: 'Please keep your prompt under 4,000 characters.' });
    return;
  }

  try {
    const interaction = await geminiClient.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      system_instruction:
        'You are the StudentOS Academic Assistant, a concise, clear study partner for college students. Explain concepts accurately, structure answers cleanly with plain prose or concise steps, and never fabricate citations or claim access to personal schedules or files that were not provided.',
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      sendJson(res, 502, {
        error: 'The assistant returned an empty response. Please try rephrasing your question.',
      });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (err: unknown) {
    handleGeminiError(res, err);
  }
}

export async function handleAIProgrammingHelpRequest(
  req: MinimalRequest,
  res: MinimalResponse,
): Promise<void> {
  if (req.method && req.method !== 'POST') {
    sendMethodNotAllowed(res, 'POST');
    return;
  }

  const geminiClient = getGeminiClient();
  if (!geminiClient) {
    sendJson(res, 503, {
      error:
        'GEMINI_API_KEY is not configured on the server. Add it to your server environment variables and redeploy.',
    });
    return;
  }

  const authorized = await verifyAuthenticatedRequest(req, res, 'AI programming help');
  if (!authorized) return;

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request payload is too large.' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  const language = typeof body.language === 'string' ? body.language.trim() : '';
  const problemTitle = typeof body.problemTitle === 'string' ? body.problemTitle.trim() : '';
  const problemDescription =
    typeof body.problemDescription === 'string' ? body.problemDescription.trim() : '';
  const code = typeof body.code === 'string' ? body.code : '';

  if (!ALLOWED_PROGRAMMING_MODES.has(mode)) {
    sendJson(res, 400, { error: 'Mode must be hint, explain, or review.' });
    return;
  }
  if (!language || !problemTitle || !problemDescription) {
    sendJson(res, 400, { error: 'Missing problem details for AI guidance.' });
    return;
  }
  if (problemDescription.length > 2500 || code.length > 10000 || problemTitle.length > 200) {
    sendJson(res, 400, { error: 'Input exceeds the allowed length limit.' });
    return;
  }

  const systemInstruction =
    mode === 'hint'
      ? 'You are a concise computer science tutor for StudentOS. Give ONE progressive, actionable hint without giving away the full solution code.'
      : mode === 'explain'
        ? 'You are a concise computer science tutor for StudentOS. Explain the core algorithm, data structure, time/space complexity, and edge cases step by step without dumping unnecessary boilerplate.'
        : 'You are a concise code reviewer for StudentOS. Review the student code for correctness, edge cases, readability, and time/space complexity. Point out concrete improvements clearly.';

  const userInput = [
    `Language: ${language}`,
    `Problem: ${problemTitle}`,
    `Description: ${problemDescription}`,
    code.trim() ? `Student Code:\n\`\`\`\n${code}\n\`\`\`` : 'Student Code: (not provided yet)',
  ].join('\n\n');

  try {
    const interaction = await geminiClient.interactions.create({
      model: GEMINI_MODEL,
      input: userInput,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      sendJson(res, 502, {
        error: 'The assistant returned an empty response. Please try again.',
      });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (err: unknown) {
    handleGeminiError(res, err);
  }
}
