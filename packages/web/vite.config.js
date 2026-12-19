import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { inlineSingleFile } from '../../tools/inline-single-file.js';

// Threads 2 web app (Svelte), built on core v2.
// SINGLE=1 builds one self-contained page (dist-web-single/) for a claude.ai preview.
const single = !!process.env.SINGLE;
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [svelte(), ...(single ? [inlineSingleFile()] : [])],
  resolve: { alias: { '@core': fileURLToPath(new URL('../core/src', import.meta.url)) } },
  build: single
    ? { outDir: '../../dist-web-single', emptyOutDir: true, modulePreload: false, cssCodeSplit: false, rolldownOptions: { output: { format: 'iife' } } }
    : { outDir: '../../dist-web', emptyOutDir: true },
});
