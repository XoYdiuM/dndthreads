// What the screens show: one day across every lane and group, who's with each group,
// and which days a lane has nothing for.
import { memberEnd } from '../roster.js';
import { TIMES, TIME_LABELS, type Branch, type Character, type Lane, type Membership, type Time, type TimelineEvent, type TimelineV2 } from './types.js';
import { eventsOn } from './order.js';
import { branchesOn } from './ops.js';

export type Row = Time | 'anytime';
export const ROWS: readonly Row[] = ['anytime', ...TIMES];
export const ROW_LABELS: Record<Row, string> = { anytime: 'During the day', ...TIME_LABELS };

/** People with a lane's track on a day (branch undefined = main track), by name. */
export function membersOnTrack(t: TimelineV2, lane: string, day: number, branch?: string): { c: Character; m: Membership }[] {
  const out: { c: Character; m: Membership }[] = [];
  for (const c of t.characters) for (const m of c.memberships) {
    if (m.lane === lane && (m.branch || undefined) === (branch || undefined) && m.from <= day && day <= memberEnd(t, m)) out.push({ c, m });
  }
  return out.sort((a, b) => a.c.name.localeCompare(b.c.name));
}

export interface Track {
  branch?: Branch;
  name: string;
  rows: Record<Row, TimelineEvent[]>;
  people: string[];
  count: number;
}
export interface DayLane { lane: Lane; tracks: Track[]; count: number }
export interface DayView { day: number; note: string; lanes: DayLane[] }

/**
 * One day opened across all lanes: each lane's tracks (main, then any groups split off
 * that day), each with its events by time of day. The main track is left out while a
 * lane is split, unless it still has events or people that day.
 */
export function dayView(t: TimelineV2, day: number): DayView {
  const lanes = t.lanes.map((lane): DayLane => {
    const track = (branch?: Branch): Track => {
      const rows = Object.fromEntries(ROWS.map((r) => [r, [] as TimelineEvent[]])) as Record<Row, TimelineEvent[]>;
      const evs = eventsOn(t, lane.id, day, branch?.id);
      for (const e of evs) rows[e.time || 'anytime'].push(e);
      const people = lane.roster ? membersOnTrack(t, lane.id, day, branch?.id).map((x) => x.c.name) : [];
      return { branch, name: branch ? branch.name : lane.name, rows, people, count: evs.length };
    };
    const groups = branchesOn(t, lane.id, day).map(track);
    const main = track();
    const tracks = groups.length && !main.count && !main.people.length ? groups : [main, ...groups];
    return { lane, tracks, count: tracks.reduce((n, x) => n + x.count, 0) };
  });
  return { day, note: t.dayNotes[day] || '', lanes };
}

/** How many events a lane has on a day, across its tracks (for a "packed" marker). */
export function eventCount(t: TimelineV2, lane: string, day: number) {
  return t.events.filter((e) => e.lane === lane && e.day === day).length;
}

/**
 * Days with no events for a lane, from its first event to where it is now (or its
 * last event). Shown as gaps to fill in.
 */
export function emptyDays(t: TimelineV2, lane: string): number[] {
  const days = new Set(t.events.filter((e) => e.lane === lane).map((e) => e.day));
  if (!days.size) return [];
  const first = Math.min(...days), l = t.lanes.find((x) => x.id === lane);
  const last = l?.now ?? Math.max(...days);
  const out = [];
  for (let d = first; d <= last; d++) if (!days.has(d)) out.push(d);
  return out;
}
