import { defineConfig } from 'vite';

// The build produces one self-contained page: the code inlined as a classic
// (non-module) script and the styles inlined, in <style id="css"> and
// <script id="appjs">. Publishing and the blank app copy needed that and are retired;
// it stays because the page tests run in jsdom, which can't load module scripts.
// Revisit once the 1.x dev kit suites are ported.
function inlineSingleFile() {
  return {
    name: 'threads-inline-single-file',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = Object.values(bundle);
        const page = files.find((f) => f.fileName.endsWith('.html'));
        if (!page) return;
        let html = String(page.source);
        const js = files.filter((f) => f.type === 'chunk');
        const css = files.filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
        // escape closing script tags so inlined code can't end its own <script>
        const code = js.map((c) => c.code).join('\n').replace(/<\/script/gi, '<\\/script');
        const styles = css.map((a) => String(a.source)).join('\n');
        html = html
          .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
          .replace(/\s*<link rel="modulepreload"[^>]*>/g, '')
          .replace(/\s*<link rel="stylesheet"[^>]*href="[^"]*assets\/[^"]*\.css"[^>]*>/g, '');
        html = html.replace('</head>', () => `<style id="css">${styles}</style>\n</head>`);
        html = html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `<script id="appjs">${code}</script>\n</body>`);
        page.source = html;
        for (const f of [...js, ...css]) delete bundle[f.fileName];
      },
    },
  };
}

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
