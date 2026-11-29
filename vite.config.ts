import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: '/' — absolute asset paths, so deep links like /unlimited (or /unlimited/) still find the
// scripts. For hosting under a subpath (e.g. GitHub Pages project sites), set base to '/<repo>/'.
export default defineConfig({
  base: '/',
  plugins: [react()],
  // pokemon.json (~320 KB raw, ~47 KB gzipped) is bundled in, which trips the default 500 KB warning.
  build: { chunkSizeWarningLimit: 800 },
});
