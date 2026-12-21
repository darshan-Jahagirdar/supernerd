/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';

export default defineConfig({
  plugins: [
    {
      name: 'local-throne',
      apply: 'serve',
      async configureServer(server) {
        if (
          server.config.mode !== 'development' ||
          server.config.isProduction ||
          process.env.VERCEL
        )
          return;
        const env = loadEnv('development', server.config.root, '');
        for (const name of [
          'VITE_SUPABASE_URL',
          'VITE_SUPABASE_ANON_KEY',
          'SUPABASE_SERVICE_ROLE_KEY',
          'GEMINI_API_KEY',
          'DAILY_BUDGET_USD',
          'AI_PROVIDER',
          'MODEL_FLASH_LITE',
          'MODEL_FLASH',
          'MODEL_EMBEDDING',
        ]) {
          if (env[name]) process.env[name] ??= env[name];
        }
        const { devApi } = await import('./server/dev/middleware.js');
        server.middlewares.use(devApi);
      },
    },
  ],
  appType: 'mpa',
  envPrefix: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'],
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/.vercel/**'],
    },
  },
  // Tests run on the deterministic mock judge and persona (no model calls).
  test: { env: { AI_PROVIDER: 'mock' } },
  build: {
    rolldownOptions: {
      input: ['index.html', 'library.html'],
    },
  },
});
