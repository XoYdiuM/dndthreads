// Load any timeline file (v1 or v2) as a clean v2 timeline. Like v1 normalize(), it
// never trusts its input: unknown fields go, lengths are capped, references are checked.
import { PALETTE, STATUS, uid, now, hex, num, str } from '../util.js';
import { parseFlux, fastSlots, blockOf } from '../flux.js';
import { TIMES, type Time, type Beat, type Branch, type Character, type Crossing, type Lane, type Membership, type Point, type Source, type Span, type Status, type TimelineEvent, type TimelineV2 } from './types.js';
import { renumber } from './order.js';

type Raw = any;

const time = (v: unknown): Time | undefined => (TIMES as readonly string[]).includes(v as string) ? (v as Time) : undefined;
const source = (s: Raw): Source | undefined => s && typeof s === 'object' && s.channel ? { channel: str(s.channel, 80), at: str(s.at, 40) } : undefined;
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v : []);
const optDay = (v: unknown): number | null => (v == null || v === '' ? null : num(v, null));

function beat(b: Raw): Beat | null {
  if (typeof b === 'string') { const text = str(b, 600).trim(); return text ? { text } : null; }
  if (!b || typeof b !== 'object') return null;
  const text = str(b.text, 600).trim();
  if (!text) return null;
  const out: Beat = { text };
  const who = list(b.who).map((w) => str(w, 80).trim()).filter(Boolean).slice(0, 20);
  if (who.length) out.who = who;
  if (b.where) out.where = str(b.where, 200);
  const t = time(b.time); if (t) out.time = t;
  const s = source(b.source); if (s) out.source = s;
  return out;
}

export function blankTimelineV2(title?: string): TimelineV2 {
  return {
    format: 'threads-timeline', version: 2, id: uid('tl'), title: title || 'Untitled campaign', subtitle: '', dayLabel: 'Day', dayCount: 10, updated: now(),
    lanes: [
      { id: uid('l'), name: 'Party', color: PALETTE[0], now: null, roster: true },
      { id: uid('l'), name: 'World events', color: PALETTE[3], now: null, roster: false },
    ],
    branches: [], events: [], crossings: [], spans: [], dayNotes: {}, characters: [], aliases: {},
  };
}

/** Clean any v1 or v2 file into a v2 timeline. v1 files migrate with nothing lost. */
export function normalizeV2(raw: Raw): TimelineV2 {
  raw = raw || {};
  const t = blankTimelineV2();
  t.id = str(raw.id, 80) || t.id;
  t.title = str(raw.title, 200) || 'Untitled campaign';
  t.subtitle = str(raw.subtitle, 600);
  t.dayLabel = str(raw.dayLabel, 30) || 'Day';
  t.updated = str(raw.updated, 40) || now();
  if (raw.origin) t.origin = str(raw.origin, 80);

  const rawLanes = list(raw.lanes);
  t.lanes = rawLanes.slice(0, 40).map((l, i): Lane => ({
    id: str(l.id, 60) || uid('l'), name: str(l.name, 80) || 'Lane ' + (i + 1), color: hex(l.color, i), now: optDay(l.now), roster: l.roster !== false,
  }));
  if (!t.lanes.length) t.lanes = blankTimelineV2().lanes;
  const laneIds = new Set(t.lanes.map((l) => l.id));

  t.branches = list(raw.branches).slice(0, 200).filter((b) => b && laneIds.has(b.lane)).map((b, i): Branch => {
    const from = Math.max(1, num(b.from, 1)), to = optDay(b.to);
    return { id: str(b.id, 60) || uid('b'), lane: b.lane, name: str(b.name, 80) || 'Group ' + (i + 1), from, to: to == null ? null : Math.max(from, to) };
  });
  const branchOk = (lane: string, branch: unknown, day: number) =>
    typeof branch === 'string' && t.branches.some((b) => b.id === branch && b.lane === lane && b.from <= day && (b.to == null || day <= b.to));

  t.spans = list(raw.spans).slice(0, 200).filter((s) => s && laneIds.has(s.lane)).map((s, i): Span => {
    const a = num(s.from, 1), b = num(s.to, a);
    return { id: str(s.id, 60) || uid('s'), lane: s.lane, from: Math.min(a, b), to: Math.max(a, b), label: str(s.label, 80), color: hex(s.color, 4 + i), flux: parseFlux(s.flux) };
  });

  const ids = new Set<string>();
  const rawEvents = list(raw.events).slice(0, 20000).filter((e) => e && laneIds.has(e.lane) && num(e.day, 0) > 0);
  t.events = rawEvents.map((e, i): TimelineEvent => {
    let id = str(e.id, 60) || uid('e');
    if (ids.has(id)) id = uid('e');
    ids.add(id);
    const ev: TimelineEvent = {
      id, lane: e.lane, day: num(e.day, 1), order: Number.isFinite(+e.order) ? +e.order : i,
      title: str(e.title, 200) || 'Untitled', where: str(e.where, 200),
      status: (Object.hasOwn(STATUS, e.status) ? e.status : 'confirmed') as Status, summary: str(e.summary, 6000),
      beats: list(e.beats).map(beat).filter((b): b is Beat => !!b).slice(0, 200),
      quotes: list(e.quotes).map((q) => ({ who: str(q && q.who, 120), text: str(q && q.text, 1200) })).filter((q) => q.text).slice(0, 50),
      notes: str(e.notes, 2000), secret: str(e.secret, 6000),
    };
    const sub = num(e.sub, 0); if (sub > 1) ev.sub = Math.min(99, sub);
    const tm = time(e.time); if (tm) ev.time = tm;
    const s = source(e.source); if (s) ev.source = s;
    return ev;
  });
  for (const e of t.events) {
    if (e.sub && e.sub > fastSlots(t, e.lane, e.day)) delete e.sub;
    const b = blockOf(t, e.lane, e.day); if (b) e.day = b.start;
  }
  // checked after the slow-span snap, since that can move an event's day
  for (const [i, e] of t.events.entries()) {
    const rb = rawEvents[i].branch;
    if (branchOk(e.lane, rb, e.day)) e.branch = rb;
  }

  const point = (p: Raw): Point => {
    const o: Point = { lane: p.lane, day: num(p.day, 1) };
    if (branchOk(p.lane, p.branch, o.day)) o.branch = p.branch;
    return o;
  };
  t.crossings = list(raw.crossings).slice(0, 2000).filter((c) => c && c.from && c.to && laneIds.has(c.from.lane) && laneIds.has(c.to.lane))
    .map((c): Crossing => ({ id: str(c.id, 60) || uid('x'), from: point(c.from), to: point(c.to), text: str(c.text, 600) }));

  if (raw.dayNotes && typeof raw.dayNotes === 'object') {
    for (const k of Object.keys(raw.dayNotes).slice(0, 2000)) {
      const v = str(raw.dayNotes[k], 4000);
      if (v && num(k, 0) > 0) t.dayNotes[num(k, 1)] = v;
    }
  }

  let chars: Raw[] | null = Array.isArray(raw.characters) ? raw.characters : null;
  if (!chars) { // v1 files before characters: lane.cast lists, from each lane's first event
    chars = [];
    rawLanes.forEach((l, i) => {
      const lid = t.lanes[i]?.id; if (!lid) return;
      const days = t.events.filter((e) => e.lane === lid).map((e) => e.day);
      const first = days.length ? Math.min(...days) : 1;
      for (let n of list(l.cast)) { n = str(n, 80).trim(); if (n) chars!.push({ name: n, memberships: [{ lane: lid, from: first, to: null }] }); }
    });
  }
  t.characters = chars.slice(0, 1000).map((c): Character => ({
    id: str(c && c.id, 60) || uid('c'), name: str(c && c.name, 80).trim(),
    memberships: list(c && c.memberships).filter((m) => m && laneIds.has(m.lane)).slice(0, 60).map((m): Membership => {
      const from = Math.max(1, num(m.from, 1)), to = optDay(m.to);
      const out: Membership = { lane: m.lane, from, to: to == null ? null : Math.max(from, to), note: str(m.note, 120) };
      if (typeof m.branch === 'string' && t.branches.some((b) => b.id === m.branch && b.lane === m.lane)) out.branch = m.branch;
      return out;
    }),
  })).filter((c) => c.name);

  if (raw.aliases && typeof raw.aliases === 'object') {
    for (const k of Object.keys(raw.aliases).slice(0, 2000)) {
      const v = str(raw.aliases[k], 80).trim(), key = str(k, 80).trim().toLowerCase();
      if (v && key && key !== v.toLowerCase()) t.aliases[key] = v;
    }
  }

  let maxDay = 1;
  for (const e of t.events) maxDay = Math.max(maxDay, e.day);
  for (const s of t.spans) maxDay = Math.max(maxDay, s.to);
  for (const b of t.branches) maxDay = Math.max(maxDay, b.to ?? b.from);
  for (const c of t.characters) for (const m of c.memberships) maxDay = Math.max(maxDay, m.to ?? m.from);
  t.dayCount = Math.min(5000, Math.max(num(raw.dayCount, 10), maxDay, 1));
  renumber(t);
  return t;
}
