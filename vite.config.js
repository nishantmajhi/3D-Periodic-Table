import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Tauri's CLI prints its own output alongside Vite's, and opens the window
  // at this fixed address (src-tauri/tauri.conf.json, build.devUrl).
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    // The stylesheet ships as written. Vite's CSS minifier (Lightning CSS)
    // reads backdrop-filter followed by -webkit-backdrop-filter as one
    // property and keeps only the prefixed form, which Chromium ignores:
    // the blur behind an open element disappeared. Unminified it is 17 kB,
    // read from disk.
    cssMinify: false,
    // The scene chunk is three.js plus React Three Fiber, about 1 MB, and is
    // read from disk inside the app, never downloaded.
    chunkSizeWarningLimit: 1500,
  },
});
