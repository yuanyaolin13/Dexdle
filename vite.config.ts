import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' keeps asset paths relative so the build works on any static host
// (GitHub Pages subpaths, Netlify, Cloudflare Pages, or opening dist/ directly).
export default defineConfig({
  base: './',
  plugins: [react()],
  // pokemon.json (~320 KB raw, ~47 KB gzipped) is bundled in, which trips the default 500 KB warning.
  build: { chunkSizeWarningLimit: 800 },
});
