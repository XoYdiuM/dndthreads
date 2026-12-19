// Runs the 1.x dev kit suites (legacy/devkit/test*.cjs) against the built page (dist/index.html)
// and reports every PASS/FAIL line as its own Vitest test. This keeps all of the
// original checks guarding the Phase 1 restructure while they're ported one by one.
// Suites 1 and 3 depended on the old campaign seed; they're rewritten in
// basics.test.js and roster.test.js against fixture().
import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// Suite 2 tested publishing to claude.ai and update notices, retired in Threads 2;
// suites 4 and 10 had their blank-app-copy steps removed for the same reason.
const SUITES = ['test4', 'test5', 'test6', 'test7', 'test8', 'test9', 'test10'];

function run(suite) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [`legacy/devkit/${suite}.cjs`, 'dist/index.html'], { cwd: root });
    let out = '';
    p.stdout.on('data', (b) => { out += b; });
    p.stderr.on('data', (b) => { out += b; });
    p.on('close', (code) => resolve({ out, code }));
  });
}

const results = await Promise.all(SUITES.map(run));

SUITES.forEach((suite, i) => {
  const { out } = results[i];
  const checks = out.split(/\r?\n/).map((l) => l.match(/^(PASS|FAIL) (.*)$/)).filter(Boolean);
  describe(`devkit ${suite}`, () => {
    for (const [, verdict, name] of checks) it(name, () => expect(verdict).toBe('PASS'));
    it('runs to the end', () => expect(out, out.slice(-2000)).toMatch(/^done$/m));
  });
});
