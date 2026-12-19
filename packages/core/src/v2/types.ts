// Timeline format v2. Extends v1: several events per lane per day, time of day,
// branches (a lane splitting into sub-tracks for a stretch of days), structured beats.

export const TIMES = ['dawn', 'morning', 'midday', 'afternoon', 'evening', 'night'] as const;
export type Time = (typeof TIMES)[number];
export const TIME_LABELS: Record<Time, string> = {
  dawn: 'Dawn', morning: 'Morning', midday: 'Midday', afternoon: 'Afternoon', evening: 'Evening', night: 'Night',
};

export type Status = 'confirmed' | 'partial' | 'placeholder' | 'upcoming';

/** Pointer into the Discord logs. */
export interface Source { channel: string; at: string }

export interface Beat {
  text: string;
  who?: string[];
  where?: string;
  time?: Time;
  source?: Source;
}

export interface Quote { who: string; text: string }

export interface Lane {
  id: string;
  name: string;
  color: string;
  now: number | null;
  roster: boolean;
}

/** A lane's sub-track for days from..to (to null = still split). */
export interface Branch {
  id: string;
  lane: string;
  name: string;
  from: number;
  to: number | null;
}

export interface TimelineEvent {
  id: string;
  lane: string;
  /** absent = the lane's main track */
  branch?: string;
  day: number;
  /** spot within a day of a fast-flux span (2..n; absent = 1) */
  sub?: number;
  /** absent = sometime that day */
  time?: Time;
  /** position among events in the same lane, branch, day, spot and time */
  order: number;
  title: string;
  where: string;
  status: Status;
  summary: string;
  beats: Beat[];
  quotes: Quote[];
  notes: string;
  secret: string;
  source?: Source;
}

export interface Point { lane: string; day: number; branch?: string }
export interface Crossing { id: string; from: Point; to: Point; text: string }

export interface Flux { mode: 'fast' | 'slow'; n: number; start: number }
export interface Span {
  id: string; lane: string; from: number; to: number; label: string; color: string; flux: Flux | null;
}

export interface Membership {
  lane: string;
  branch?: string;
  from: number;
  to: number | null;
  note: string;
}
export interface Character { id: string; name: string; memberships: Membership[] }

export interface TimelineV2 {
  format: 'threads-timeline';
  version: 2;
  id: string;
  title: string;
  subtitle: string;
  dayLabel: string;
  dayCount: number;
  updated: string;
  origin?: string;
  lanes: Lane[];
  branches: Branch[];
  events: TimelineEvent[];
  crossings: Crossing[];
  spans: Span[];
  dayNotes: Record<number, string>;
  characters: Character[];
  /** spelling variant (lower case) -> preferred name */
  aliases: Record<string, string>;
}
