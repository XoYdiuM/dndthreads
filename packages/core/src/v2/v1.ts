// Export a v2 timeline in the v1 format, for Threads 1.x. v1 has one event per lane per
// day and no groups, so a day with several events becomes one event whose beats list
// them in order, each labeled with its group and time of day.
import { clone } from '../util.js';
import { tidyStints } from '../roster.js';
import { TIME_LABELS, type TimelineEvent, type TimelineV2 } from './types.js';
import { byPosition } from './order.js';

export function toV1(t: TimelineV2): any {
  const branchName = (id?: string) => (id ? t.branches.find((b) => b.id === id)?.name || '' : '');
  const branchRank = (id?: string) => (id ? 1 + t.branches.findIndex((b) => b.id === id) : 0);
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of t.events) {
    const k = [e.lane, e.day, e.sub || 1].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }
  const events = [...groups.values()].map((g) => {
    g.sort((a, b) => branchRank(a.branch) - branchRank(b.branch) || byPosition(a, b));
    const first = g[0];
    const base = { id: first.id, lane: first.lane, day: first.day, ...(first.sub ? { sub: first.sub } : {}), status: first.status };
    if (g.length === 1) {
      return { ...base, title: first.title, where: first.where, summary: first.summary, beats: first.beats.map((b) => b.text),
        quotes: clone(first.quotes), notes: first.notes, secret: first.secret };
    }
    const label = (e: TimelineEvent) => [branchName(e.branch), e.time ? TIME_LABELS[e.time] : ''].filter(Boolean).join(', ');
    const join = (xs: string[], sep: string) => xs.filter(Boolean).join(sep);
    return {
      ...base,
      title: join(g.map((e) => e.title), ' · ').slice(0, 200),
      where: join([...new Set(g.map((e) => e.where))], ' / ').slice(0, 200),
      summary: join(g.map((e) => e.summary), ' '),
      beats: g.flatMap((e) => [(label(e) ? label(e) + ': ' : '') + e.title, ...e.beats.map((b) => b.text)]),
      quotes: g.flatMap((e) => clone(e.quotes)),
      notes: join(g.map((e) => e.notes), '\n'),
      secret: join(g.map((e) => e.secret), '\n'),
    };
  });
  const point = (p: { lane: string; day: number }) => ({ lane: p.lane, day: p.day });
  const characters = t.characters.map((c) => {
    const k = { id: c.id, name: c.name, memberships: c.memberships.map((m) => ({ lane: m.lane, from: m.from, to: m.to, note: m.note })) };
    tidyStints(k);
    return k;
  });
  return {
    format: 'threads-timeline', version: 1, id: t.id, title: t.title, subtitle: t.subtitle, dayLabel: t.dayLabel, dayCount: t.dayCount,
    updated: t.updated, ...(t.origin ? { origin: t.origin } : {}),
    lanes: clone(t.lanes), events,
    crossings: t.crossings.map((x) => ({ id: x.id, from: point(x.from), to: point(x.to), text: x.text })),
    spans: clone(t.spans), dayNotes: clone(t.dayNotes), characters,
  };
}
