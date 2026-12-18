// Build the app once before the page tests run; they boot dist/index.html in jsdom.
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

export default async function setup() {
  await build({ configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)), logLevel: 'warn' });
}
