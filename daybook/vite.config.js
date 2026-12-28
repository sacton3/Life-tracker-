import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the built app works from any folder or host.
// VITE_DEMO=1 builds the sample copy: made-up data, and no database code at all.
const backend = process.env.VITE_DEMO ? './src/lib/demo.js' : './src/lib/live.js';
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { alias: { '#backend': fileURLToPath(new URL(backend, import.meta.url)) } },
});
