import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const CHAT_SYSTEM_INSTRUCTION = `You are OpenHands, a senior software engineering coding agent inside a repository workspace.
Given a user prompt, workspace name, and enabled skills, respond with a structured engineering plan and action trace.
Keep inline file names wrapped in backticks (e.g. \`jwt.ts\`, \`refresh.ts\`).
Set requiresConfirmation=true when the next step edits source files or runs mutations.`;

const chatResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short 3-5 word conversation title if starting a new chat.',
    },
    thinking: {
      type: Type.STRING,
      description: 'Brief 1-2 sentence reasoning trace.',
    },
    statusText: {
      type: Type.STRING,
      description: 'Short status line describing inspection step.',
    },
    content: {
      type: Type.STRING,
      description: 'Clear 1-3 sentence engineering response with backtick-wrapped file names.',
    },
    requiresConfirmation: {
      type: Type.BOOLEAN,
      description: 'True if awaiting user Continue/Cancel approval before applying edits.',
    },
    nextStepSummary: {
      type: Type.STRING,
      description: 'Summary shown if the user clicks Continue.',
    },
    actions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          target: { type: Type.STRING },
          status: { type: Type.STRING },
          output: { type: Type.STRING },
        },
        required: ['name', 'target', 'status', 'output'],
      },
    },
  },
  required: ['title', 'thinking', 'statusText', 'content', 'requiresConfirmation', 'actions'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/chat', async (req, res) => {
    const { prompt, workspace, enabledSkills, profile } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your key in .env to run live agent conversations.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });

      const contextText = [
        `Workspace: ${typeof workspace === 'string' ? workspace : 'acme/frontend-app'}`,
        `Agent Profile: ${typeof profile === 'string' ? profile : 'Fast iteration'}`,
        Array.isArray(enabledSkills) && enabledSkills.length
          ? `Active Skills: ${enabledSkills.join(', ')}`
          : '',
        `User Request: ${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n');

      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contextText,
        config: {
          systemInstruction: CHAT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: chatResponseSchema,
        },
      });

      const raw = (result.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'Model returned an empty response.' });
        return;
      }

      res.json(JSON.parse(raw));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to process agent turn.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpenHands Workspace server listening on http://localhost:${PORT}`);
  });
}

startServer();
