// Boots the single-file Threads page in jsdom so tests can drive it like a browser.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';

export const PAGE = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');

const SEED_OPEN = '<script type="application/json" id="seed">';

/** Replace the page's baked-in seed with a workspace (or a single timeline). */
export function withSeed(html, seed) {
  const ws = seed && seed.timelines ? seed : { format: 'threads-workspace', version: 1, current: seed ? seed.id : '', timelines: seed ? [seed] : [] };
  const i = html.indexOf(SEED_OPEN);
  const j = html.indexOf('</script>', i);
  if (i < 0 || j < 0) throw new Error('seed script not found');
  return html.slice(0, i + SEED_OPEN.length) + JSON.stringify(ws).replace(/</g, '\\u003c') + html.slice(j);
}

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/**
 * Boot a page. Options:
 *  html     full document (default: the repo's index.html)
 *  seed     timeline or workspace to bake in instead of the page's own
 *  store    object standing in for localStorage (shared between boots if you pass the same one)
 *  claude   true for a mock claude.ai host (artifact, downloads, user); or an object to override parts
 *  welcomed false to behave like a first-time visitor
 */
export async function boot({ html = PAGE, seed, store = {}, claude = null, welcomed = true } = {}) {
  if (seed) html = withSeed(html, seed);
  if (welcomed && !('threads-welcomed' in store)) store['threads-welcomed'] = '1';
  const host = { published: null, saved: [], canEdit: true };
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://example.test/',
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', {
        value: {
          getItem: (k) => (k in store ? store[k] : null),
          setItem: (k, v) => { store[k] = String(v); },
          removeItem: (k) => { delete store[k]; },
        },
      });
      if (w.HTMLDialogElement) {
        w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
      }
      w.Element.prototype.scrollTo = function () {};
      w.Element.prototype.scrollIntoView = function () {};
      w.matchMedia = () => ({ matches: false });
      // Deterministic: no Save-as picker and no blob URLs unless a test adds them.
      delete w.showSaveFilePicker;
      w.URL.createObjectURL = undefined;
      if (claude) {
        const o = typeof claude === 'object' ? claude : {};
        w.claude = {
          use: (n) => Promise.resolve(
            n === 'artifact' ? (o.artifact !== undefined ? o.artifact : { publish: (doc) => { host.published = doc; return Promise.resolve({}); } })
            : n === 'downloads' ? (o.downloads !== undefined ? o.downloads : { save: (r) => { host.saved.push(r); return Promise.resolve({}); } })
            : n === 'user' ? { canEdit: () => Promise.resolve(o.canEdit !== undefined ? o.canEdit : host.canEdit) }
            : null),
        };
      }
    },
  });
  await tick(20);
  const w = dom.window, d = w.document;
  const $ = (s, r = d) => r.querySelector(s);
  const $$ = (s, r = d) => [...r.querySelectorAll(s)];
  const click = (el) => { if (!el) throw new Error('nothing to click'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const type = (el, v, ev) => { if (!el) throw new Error('no input'); el.value = v; el.dispatchEvent(new w.Event(ev || (el.tagName === 'SELECT' ? 'change' : 'input'), { bubbles: true })); };
  const flush = () => w.dispatchEvent(new w.Event('pagehide'));
  const saved = () => JSON.parse(store['threads-workspace-v1']);
  /** an event node on the timeline whose label matches */
  const node = (re) => $$('#tl g.node').find((g) => re.test(g.getAttribute('aria-label') || ''));
  /** the day column hit area for day n */
  const dayCol = (n) => $$('#tl rect.colhit').find((r) => r.querySelector('title').textContent.endsWith(' ' + n));
  /** an empty edit-mode cell, by visible lane index and day (uniform layout: no faster spans) */
  const cell = (lane, day) => $$('#tl rect.cell').find((c) => +c.getAttribute('y') === 35 + lane * 70 && +c.getAttribute('x') === 3 + (day - 1) * 46);
  return { dom, w, d, $, $$, click, type, flush, saved, node, dayCol, cell, store, host };
}

export { fixture } from './fixture.js';
