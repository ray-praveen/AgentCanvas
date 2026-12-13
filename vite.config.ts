import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const viteClerkKey = env.VITE_CLERK_PUBLISHABLE_KEY?.trim() ?? '';
  const serverClerkKey = env.CLERK_PUBLISHABLE_KEY?.trim() ?? '';
  const resolvedClerkKey = /^pk_(test|live)_/.test(viteClerkKey)
    ? viteClerkKey
    : /^pk_(test|live)_/.test(serverClerkKey)
      ? serverClerkKey
      : viteClerkKey || serverClerkKey;

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_CLERK_PUBLISHABLE_KEY': JSON.stringify(resolvedClerkKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
