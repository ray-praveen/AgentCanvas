import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createApiApp } from './src/server/apiApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const DEFAULT_PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function listenWithFallback(
  app: express.Express,
  preferredPort: number,
  fallbackPort: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = app.listen(preferredPort, '0.0.0.0', () => {
      resolve(preferredPort);
    });
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== fallbackPort) {
        console.warn(
          `Port ${preferredPort} is already in use; falling back to http://localhost:${fallbackPort}`,
        );
        const fallbackServer = app.listen(fallbackPort, '0.0.0.0', () => {
          resolve(fallbackPort);
        });
        fallbackServer.on('error', reject);
      } else {
        reject(err);
      }
    });
  });
}

async function startServer() {
  const app = createApiApp();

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

  const boundPort = await listenWithFallback(app, DEFAULT_PORT, 3005);
  console.log(`CanvixAI server listening on http://localhost:${boundPort}`);
}

startServer();
