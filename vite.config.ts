import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'mpa',
  envPrefix: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'],
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/.vercel/**'],
    },
  },
  build: {
    rolldownOptions: {
      input: ['index.html', 'library.html'],
    },
  },
});
