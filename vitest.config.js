import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.js', 'packages/*/test/**/*.test.js'],
    globalSetup: ['test/global-setup.js'],
  },
});
