// Checks that point out likely mistakes. They never change anything; the app lists them.
import type { TimelineEvent, TimelineV2 } from './types.js';
import { membersOnTrack } from './view.js';
import { branchById } from './ops.js';

export type IssueKind = 'duplicate-quote' | 'alias' | 'not-with-lane';
export interface Issue { kind: IssueKind; event: string; message: string }

const squash = (s: string) => s.toLowerCase().replace(/[“”"‘’']/g, '').replace(/\s+/g, ' ').trim();

/** The preferred spelling of a name or place, from the alias list. */
export function canonical(t: TimelineV2, name: string): string {
  return t.aliases[name.trim().toLowerCase()] || name.trim();
}

export function lint(t: TimelineV2): Issue[] {
  const issues: Issue[] = [];
  const label = (e: TimelineEvent) => `${t.dayLabel} ${e.day}, ${e.title}`;

  // the same quote twice
  const quotes = new Map<string, TimelineEvent>();
  for (const e of t.events) for (const q of e.quotes) {
    const k = squash(q.text);
    const first = quotes.get(k);
    if (first) issues.push({ kind: 'duplicate-quote', event: e.id, message: `${label(e)}: the quote “${q.text.slice(0, 60)}” also appears in ${label(first)}.` });
    else quotes.set(k, e);
  }

  // spelling variants of names and places
  const seen = new Set<string>();
  const checkName = (e: TimelineEvent, name: string | undefined) => {
    if (!name) return;
    const c = t.aliases[name.trim().toLowerCase()];
    const k = e.id + '|' + name.toLowerCase();
    if (c && c !== name.trim() && !seen.has(k)) {
      seen.add(k);
      issues.push({ kind: 'alias', event: e.id, message: `${label(e)}: “${name}” is usually written “${c}”.` });
    }
  };
  for (const e of t.events) {
    checkName(e, e.where);
    for (const b of e.beats) { checkName(e, b.where); b.who?.forEach((w) => checkName(e, w)); }
    for (const q of e.quotes) checkName(e, q.who);
  }

  // people named in a beat who aren't with that lane (or group) that day
  const byName = new Map(t.characters.map((c) => [c.name.toLowerCase(), c]));
  for (const e of t.events) {
    const lane = t.lanes.find((l) => l.id === e.lane);
    if (!lane?.roster) continue;
    const here = new Set(membersOnTrack(t, e.lane, e.day, e.branch).map((x) => x.c.id));
    const where = e.branch ? `${lane.name} (${branchById(t, e.branch)?.name})` : lane.name;
    const named = new Set<string>();
    for (const b of e.beats) for (const w of b.who || []) named.add(canonical(t, w));
    for (const n of named) {
      const c = byName.get(n.toLowerCase());
      if (c && !here.has(c.id)) issues.push({ kind: 'not-with-lane', event: e.id, message: `${label(e)}: ${c.name} is named, but isn’t with ${where} that day.` });
    }
  }
  return issues;
}
