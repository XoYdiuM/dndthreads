import { defineConfig } from 'vite';
import { inlineSingleFile } from './tools/inline-single-file.js';

// The 1.x app. See tools/inline-single-file.js for why it builds to one file.
export default defineConfig({
  root: 'packages/app',
  plugins: [inlineSingleFile()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    minify: false,
    modulePreload: false,
    cssCodeSplit: false,
    rolldownOptions: { output: { format: 'iife' } },
  },
});
