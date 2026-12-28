import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function isConfiguredValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    !trimmed.includes('MY_GEMINI_API_KEY') &&
    !trimmed.includes('YOUR_PROJECT_REF') &&
    !trimmed.includes('YOUR_SUPABASE_ANON_KEY')
  );
}

const geminiApiKey = process.env.GEMINI_API_KEY;
const hasGeminiKey = isConfiguredValue(geminiApiKey);

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
const hasSupabaseConfig = isConfiguredValue(supabaseUrl) && isConfiguredValue(supabaseAnonKey);

const geminiClient = hasGeminiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const supabaseAuthVerifier = hasSupabaseConfig
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    configured: Boolean(geminiClient),
    authConfigured: Boolean(supabaseAuthVerifier),
    model: geminiClient ? 'gemini-helium' : null,
  });
});

app.post('/api/ai/assistant', async (req: Request, res: Response) => {
  if (!geminiClient) {
    res.status(503).json({
      error: 'The AI Assistant backend is not configured yet.',
    });
    return;
  }

  if (!supabaseAuthVerifier) {
    res.status(503).json({
      error: 'Authentication is not configured yet. Connect Supabase to use the AI Assistant.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in is required to use the AI Assistant.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const { data, error } = await supabaseAuthVerifier.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
  } catch {
    res.status(401).json({ error: 'Unable to verify your session right now.' });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a question before submitting.' });
    return;
  }
  if (prompt.length > 4000) {
    res.status(400).json({ error: 'Please keep your prompt under 4,000 characters.' });
    return;
  }

  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are the StudentOS Academic Assistant, a concise, clear study partner for college students. Explain concepts accurately, structure answers cleanly with plain prose or concise steps, and never fabricate citations or claim access to personal schedules or files that were not provided.',
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({
        error: 'The assistant returned an empty response. Please try rephrasing your question.',
      });
      return;
    }

    res.json({ reply });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(503).json({
        error: 'The server Gemini API configuration could not be verified. Check Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    res.status(502).json({
      error: 'Unable to reach the AI service right now. Please try again shortly.',
    });
  }
});

const ALLOWED_PROGRAMMING_MODES = new Set(['hint', 'explain', 'review']);

app.post('/api/ai/programming-help', async (req: Request, res: Response) => {
  if (!geminiClient) {
    res.status(503).json({ error: 'The AI Assistant backend is not configured yet.' });
    return;
  }

  if (!supabaseAuthVerifier) {
    res.status(503).json({
      error: 'Authentication is not configured yet. Connect Supabase to use AI programming help.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in is required to use AI programming help.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const { data, error } = await supabaseAuthVerifier.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
  } catch {
    res.status(401).json({ error: 'Unable to verify your session right now.' });
    return;
  }

  const mode = typeof req.body?.mode === 'string' ? req.body.mode.trim().toLowerCase() : '';
  const language = typeof req.body?.language === 'string' ? req.body.language.trim() : '';
  const problemTitle =
    typeof req.body?.problemTitle === 'string' ? req.body.problemTitle.trim() : '';
  const problemDescription =
    typeof req.body?.problemDescription === 'string' ? req.body.problemDescription.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code : '';

  if (!ALLOWED_PROGRAMMING_MODES.has(mode)) {
    res.status(400).json({ error: 'Mode must be hint, explain, or review.' });
    return;
  }
  if (!language || !problemTitle || !problemDescription) {
    res.status(400).json({ error: 'Missing problem details for AI guidance.' });
    return;
  }
  if (problemDescription.length > 2500 || code.length > 10000 || problemTitle.length > 200) {
    res.status(400).json({ error: 'Input exceeds the allowed length limit.' });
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
      model: 'gemini-helium',
      input: userInput,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({
        error: 'The assistant returned an empty response. Please try again.',
      });
      return;
    }

    res.json({ reply });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(503).json({
        error: 'The server Gemini API configuration could not be verified. Check Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    res.status(502).json({
      error: 'Unable to reach the AI service right now. Please try again shortly.',
    });
  }
});

// Return JSON 404 for unknown API paths before SPA fallback
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const srcAssetsDir = path.resolve(__dirname, 'dist/src/assets');
    if (fs.existsSync(srcAssetsDir)) {
      app.use('/src/assets', express.static(srcAssetsDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudentOS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
