// Where events sit within a day: track (main or branch), spot, time of day, then order.
import { TIMES, type TimelineEvent, type TimelineV2 } from './types.js';

const timeIndex = (e: TimelineEvent) => (e.time ? TIMES.indexOf(e.time) : -1);

/** Events in the same group share lane, branch, day, spot and time; order numbers them 0..n-1. */
export const groupKey = (e: Pick<TimelineEvent, 'lane' | 'branch' | 'day' | 'sub' | 'time'>) =>
  [e.lane, e.branch || '', e.day, e.sub || 1, e.time || ''].join('|');

/** Sort within a day: spot, then time (untimed first), then order. */
export function byPosition(a: TimelineEvent, b: TimelineEvent) {
  return (a.sub || 1) - (b.sub || 1) || timeIndex(a) - timeIndex(b) || a.order - b.order;
}

/** Make order numbers dense (0, 1, 2...) within every group, keeping their sequence. */
export function renumber(t: TimelineV2) {
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of t.events) {
    const k = groupKey(e);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }
  for (const g of groups.values()) g.sort((a, b) => a.order - b.order).forEach((e, i) => { e.order = i; });
}

/** A track's events on one day, in reading order. branch undefined = the main track. */
export function eventsOn(t: TimelineV2, lane: string, day: number, branch?: string) {
  return t.events.filter((e) => e.lane === lane && e.day === day && (e.branch || undefined) === (branch || undefined)).sort(byPosition);
}

/** Every event on a lane that day, across its tracks. */
export function laneEventsOn(t: TimelineV2, lane: string, day: number) {
  return t.events.filter((e) => e.lane === lane && e.day === day);
}
