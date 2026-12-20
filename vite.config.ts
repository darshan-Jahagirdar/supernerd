/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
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
