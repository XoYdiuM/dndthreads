import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: { '@core': fileURLToPath(new URL('packages/core/src', import.meta.url)) },
    conditions: ['browser'],
  },
  test: {
    include: ['test/**/*.test.js', 'packages/*/test/**/*.test.{js,ts}'],
    globalSetup: ['test/global-setup.js'],
  },
});
