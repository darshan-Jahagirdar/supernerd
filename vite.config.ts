/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig({
  plugins: [
    {
      name: 'same-origin-ktx2-worker',
      apply: 'build',
      generateBundle() {
        // Mirror the worker assembled by KTX2Loader.init from the pinned Three.js
        // package. Vercel's CSP permits static same-origin workers, not blob URLs.
        const loader = KTX2Loader as unknown as Record<string, unknown>;
        const constants = ['EngineFormat', 'EngineType', 'TranscoderFormat', 'BasisFormat'];
        const worker = String(loader.BasisWorker);
        if (!worker.includes('addEventListener') || constants.some((key) => !loader[key]))
          throw new Error('Check the KTX2 worker format after upgrading Three.js');
        const basis = createRequire(import.meta.url).resolve('three/addons/libs/basis/basis_transcoder.js');
        this.emitFile({
          type: 'asset',
          fileName: 'assets/ktx2-worker.js',
          source: [
            ...constants.map((key) => `let _${key} = ${JSON.stringify(loader[key])};`),
            readFileSync(basis, 'utf8'),
            worker.slice(worker.indexOf('{') + 1, worker.lastIndexOf('}')),
          ].join('\n'),
        });
      },
    },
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
