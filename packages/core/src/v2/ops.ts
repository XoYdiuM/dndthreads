// Edits on a v2 timeline. Each one mutates t in place and says whether it worked,
// so the app can call it straight from a drag and drop and undo with a snapshot.
import { uid } from '../util.js';
import { fastSlots, blockOf } from '../flux.js';
import { type Branch, type Time, type TimelineEvent, type TimelineV2 } from './types.js';
import { byPosition, groupKey, renumber } from './order.js';

export type Result = { ok: true } | { ok: false; reason: string };
const fail = (reason: string): Result => ({ ok: false, reason });

export const branchById = (t: TimelineV2, id: string) => t.branches.find((b) => b.id === id);
export const branchActive = (b: Branch, day: number) => b.from <= day && (b.to == null || day <= b.to);

/** Branches of a lane in use on a day. */
export const branchesOn = (t: TimelineV2, lane: string, day: number) => t.branches.filter((b) => b.lane === lane && branchActive(b, day));

function groupOf(t: TimelineV2, key: string, except?: TimelineEvent) {
  return t.events.filter((e) => e !== except && groupKey(e) === key).sort(byPosition);
}

export interface NewEvent {
  lane: string; day: number; branch?: string; sub?: number; time?: Time; title?: string; index?: number;
}

/** Add an event; it goes at the end of its group unless index says otherwise. */
export function addEvent(t: TimelineV2, init: NewEvent): TimelineEvent | null {
  if (!t.lanes.some((l) => l.id === init.lane) || !(init.day >= 1)) return null;
  const e: TimelineEvent = {
    id: uid('e'), lane: init.lane, day: init.day, order: 0, title: init.title || 'Untitled', where: '', status: 'confirmed',
    summary: '', beats: [], quotes: [], notes: '', secret: '',
  };
  t.events.push(e);
  const r = moveEvent(t, e.id, { branch: init.branch ?? null, sub: init.sub ?? null, time: init.time ?? null, index: init.index });
  if (!r.ok) { t.events.splice(t.events.indexOf(e), 1); return null; }
  t.dayCount = Math.max(t.dayCount, e.day);
  return e;
}

export interface MoveTo {
  lane?: string;
  day?: number;
  /** null = main track; undefined = keep (falls back to main if it doesn't fit) */
  branch?: string | null;
  sub?: number | null;
  time?: Time | null;
  /** position in the target group; default: the end */
  index?: number;
}

/**
 * Move an event to another lane, day, track, spot, time or position. This is the one
 * call behind every drag and drop. Fields left out keep their value where they still fit.
 */
export function moveEvent(t: TimelineV2, id: string, to: MoveTo): Result {
  const e = t.events.find((x) => x.id === id);
  if (!e) return fail('No such event.');
  const lane = to.lane ?? e.lane;
  if (!t.lanes.some((l) => l.id === lane)) return fail('No such lane.');
  let day = to.day ?? e.day;
  if (!(day >= 1)) return fail('Days start at 1.');
  const block = blockOf(t, lane, day);
  if (block) day = block.start;

  let branch: string | undefined;
  if (to.branch) {
    const b = branchById(t, to.branch);
    if (!b || b.lane !== lane) return fail('That group belongs to another lane.');
    if (!branchActive(b, day)) return fail(`${b.name} isn’t split off on that day.`);
    branch = b.id;
  } else if (to.branch === undefined && e.branch && lane === e.lane) {
    const b = branchById(t, e.branch);
    if (b && branchActive(b, day)) branch = b.id;
  }

  const slots = fastSlots(t, lane, day);
  let sub = to.sub === undefined ? e.sub : to.sub ?? undefined;
  if (sub && sub > slots) {
    if (to.sub) return fail('There’s no such spot on that day.');
    sub = undefined;
  }
  const time = to.time === undefined ? e.time : to.time ?? undefined;

  const oldKey = groupKey(e);
  Object.assign(e, { lane, day });
  if (branch) e.branch = branch; else delete e.branch;
  if (sub && sub > 1) e.sub = sub; else delete e.sub;
  if (time) e.time = time; else delete e.time;

  const target = groupOf(t, groupKey(e), e);
  const at = to.index == null ? target.length : Math.max(0, Math.min(target.length, to.index));
  target.splice(at, 0, e);
  target.forEach((x, i) => { x.order = i; });
  groupOf(t, oldKey).forEach((x, i) => { x.order = i; });
  t.dayCount = Math.max(t.dayCount, day);
  return { ok: true };
}

/** Delete an event. */
export function removeEvent(t: TimelineV2, id: string): Result {
  const i = t.events.findIndex((e) => e.id === id);
  if (i < 0) return fail('No such event.');
  t.events.splice(i, 1);
  renumber(t);
  return { ok: true };
}

/**
 * Split a lane into groups from a day on (to null = until they rejoin). Events stay on
 * the main track until moved; the main track keeps going too, for anyone not in a group.
 */
export function splitLane(t: TimelineV2, lane: string, from: number, names: string[], to: number | null = null): Branch[] {
  if (!t.lanes.some((l) => l.id === lane) || !(from >= 1)) return [];
  const made = names.map((n) => n.trim()).filter(Boolean).map((name): Branch => ({ id: uid('b'), lane, name: name.slice(0, 80), from, to: to == null ? null : Math.max(from, to) }));
  t.branches.push(...made);
  if (to != null) t.dayCount = Math.max(t.dayCount, to);
  return made;
}

/**
 * End a group on its last day: the people in it rejoin the main track the next day,
 * and any of its events after that day move to the main track.
 */
export function endBranch(t: TimelineV2, id: string, last: number): Result {
  const b = branchById(t, id);
  if (!b) return fail('No such group.');
  if (last < b.from) return fail('A group can’t end before it starts.');
  b.to = last;
  for (const e of t.events) if (e.branch === id && e.day > last) delete e.branch;
  for (const x of t.crossings) for (const p of [x.from, x.to]) if (p.branch === id && p.day > last) delete p.branch;
  for (const c of t.characters) {
    const extra = [];
    for (const m of c.memberships) {
      if (m.branch !== id) continue;
      if (m.from > last) { delete m.branch; continue; }
      if (m.to == null || m.to > last) {
        extra.push({ lane: m.lane, from: last + 1, to: m.to, note: m.note });
        m.to = last; m.note = '';
      }
    }
    c.memberships.push(...extra);
  }
  renumber(t);
  return { ok: true };
}

/** Remove a group entirely; its events, connections and people go back to the main track. */
export function removeBranch(t: TimelineV2, id: string): Result {
  const i = t.branches.findIndex((b) => b.id === id);
  if (i < 0) return fail('No such group.');
  t.branches.splice(i, 1);
  for (const e of t.events) if (e.branch === id) delete e.branch;
  for (const x of t.crossings) for (const p of [x.from, x.to]) if (p.branch === id) delete p.branch;
  for (const c of t.characters) for (const m of c.memberships) if (m.branch === id) delete m.branch;
  renumber(t);
  return { ok: true };
}

/**
 * Put a character into a group (or back on the main track with branch null) for the
 * group's days, starting from a given day (default: the group's first day). Their
 * stint with the lane is cut around those days, so they rejoin the main track after.
 */
export function assignToBranch(t: TimelineV2, charId: string, lane: string, branch: string | null, from?: number): Result {
  const c = t.characters.find((x) => x.id === charId);
  if (!c) return fail('No such character.');
  const b = branch ? branchById(t, branch) : undefined;
  if (branch && (!b || b.lane !== lane)) return fail('That group belongs to another lane.');
  const start = from ?? b?.from ?? 1;
  if (b && !branchActive(b, start)) return fail(`${b.name} isn’t split off on that day.`);
  const end = b ? b.to : null;
  const m = c.memberships.find((x) => x.lane === lane && x.from <= start && (x.to == null || x.to >= start));
  if (!m) return fail(`${c.name} isn’t with that lane on that day.`);
  if ((m.branch || null) === branch) return { ok: true };
  const pieces = [];
  if (m.from < start) pieces.push({ ...m, to: start - 1, note: '' });
  const piece: typeof m = { lane, from: start, to: end == null ? m.to : m.to == null ? end : Math.min(end, m.to), note: '' };
  if (branch) piece.branch = branch;
  pieces.push(piece);
  if (piece.to != null && (m.to == null || m.to > piece.to)) {
    const rest: typeof m = { lane, from: piece.to + 1, to: m.to, note: m.note };
    if (m.branch) rest.branch = m.branch;
    pieces.push(rest);
  } else piece.note = m.note;
  c.memberships.splice(c.memberships.indexOf(m), 1, ...pieces);
  return { ok: true };
}
