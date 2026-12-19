// The open timeline, the selected day, undo, and saving to this browser.
// Every edit goes through edit(): it snapshots for undo, runs a core v2 operation,
// shows the reason if the operation refused, and saves.
import { normalizeV2, toV1, moveEvent, type MoveTo, type Time, type TimelineV2 } from '@core/v2/index.ts';
import type { DropTarget } from './drag.svelte';
import example from '../example.json';

export const STORAGE_KEY = 'threads2-timeline';
const PREFS_KEY = 'threads2-prefs';
const V1_KEY = 'threads-workspace-v1';

type Outcome = { ok: boolean; reason?: string } | void | null | false | object;

function readStorage(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

/** This browser's Threads 2 timeline; else the current 1.x one; else the example. */
export function loadInitial(): TimelineV2 {
  const mine = readStorage(STORAGE_KEY);
  if (mine) { try { return normalizeV2(JSON.parse(mine)); } catch { /* fall through */ } }
  const old = readStorage(V1_KEY);
  if (old) {
    try {
      const ws = JSON.parse(old);
      const t = ws.timelines?.find((x: any) => x.id === ws.current) || ws.timelines?.[0];
      if (t) return normalizeV2(t);
    } catch { /* fall through */ }
  }
  return normalizeV2(example);
}

type Prefs = { view: 'overview' | 'day'; theme: 'dark' | 'light' };
function readPrefs(): Prefs {
  try { const p = JSON.parse(readStorage(PREFS_KEY) || '{}'); return { view: p.view === 'day' ? 'day' : 'overview', theme: p.theme === 'light' ? 'light' : 'dark' }; }
  catch { return { view: 'overview', theme: 'dark' }; }
}

export class Store {
  t = $state<TimelineV2>(normalizeV2(example));
  day = $state(1);
  /** overview (all days) or one day; and the color theme (dark unless chosen otherwise) */
  view = $state<Prefs['view']>('overview');
  theme = $state<Prefs['theme']>('dark');
  /** the overview's side panel (or phone sheet) showing the selected day */
  panel = $state(false);
  toast = $state('');
  private undoStack: string[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  canUndo = $state(false);

  constructor(t?: TimelineV2) {
    this.t = t ?? loadInitial();
    const p = readPrefs();
    this.view = p.view; this.theme = p.theme;
    this.day = Math.min(this.t.dayCount, Math.max(1, this.firstBusyDay()));
  }

  private firstBusyDay() {
    const now = this.t.lanes.map((l) => l.now).filter((n): n is number => n != null);
    return now.length ? Math.max(...now) : 1;
  }

  say(msg: string) {
    this.toast = msg;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toast = ''; }, 4000);
  }

  /** Run an edit with undo. Returns false (and says why) if the operation refused. */
  edit(fn: (t: TimelineV2) => Outcome, done?: string): boolean {
    const snap = JSON.stringify(this.t);
    const r = fn(this.t) as any;
    if (r === null || r === false || (r && r.ok === false)) {
      this.t = normalizeV2(JSON.parse(snap));
      if (r && r.reason) this.say(r.reason);
      return false;
    }
    this.undoStack.push(snap);
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.canUndo = true;
    this.t.updated = new Date().toISOString();
    this.save();
    if (done) this.say(done);
    return true;
  }

  undo() {
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.t = normalizeV2(JSON.parse(snap));
    this.canUndo = this.undoStack.length > 0;
    this.save();
    this.say('Undone.');
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.t)); } catch { this.say('Couldn’t save in this browser.'); }
  }

  setPrefs(p: Partial<Prefs>) {
    if (p.view) this.view = p.view;
    if (p.theme) this.theme = p.theme;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ view: this.view, theme: this.theme })); } catch { /* fine */ }
  }

  /** open one day in the day view */
  openDay(day: number) {
    this.goTo(day);
    this.panel = false;
    this.setPrefs({ view: 'day' });
  }

  /** show a day in the overview's side panel, keeping the calendar in view */
  peek(day: number) {
    this.goTo(day);
    this.panel = true;
  }

  /**
   * Where a dragged event lands. A calendar cell names a lane and day; a day-view slot
   * names a lane, group and time on the selected day; a day button moves it a day.
   */
  dropEvent(id: string, target: DropTarget) {
    const e = this.t.events.find((x) => x.id === id);
    if (!e) return;
    const label = this.t.dayLabel;
    if (target.kind === 'day') {
      const day = target.day!;
      if (day < 1) return;
      if (this.edit((t) => moveEvent(t, id, { day }), `Moved “${e.title}” to ${label} ${day}.`)) this.goTo(day);
      return;
    }
    if (target.kind !== 'cell' || !target.lane) return;
    const day = target.day ?? this.day;
    const to: MoveTo = { lane: target.lane, day };
    if (target.day == null) {
      to.branch = target.branch || null;
      to.time = target.time === 'anytime' ? null : (target.time as Time);
      to.index = target.index;
    } else if (e.lane === target.lane && e.day === day) return;
    this.edit((t) => moveEvent(t, id, to), day !== e.day ? `Moved “${e.title}” to ${label} ${day}.` : undefined);
  }

  goTo(day: number) {
    this.day = Math.max(1, Math.min(this.t.dayCount, day));
  }

  /** Replace the timeline with a file's contents (v1 or v2). */
  load(text: string): boolean {
    let raw;
    try { raw = JSON.parse(text); } catch { this.say('That file isn’t a Threads timeline.'); return false; }
    const t = raw && raw.timelines ? raw.timelines.find((x: any) => x.id === raw.current) || raw.timelines[0] : raw;
    if (!t || !Array.isArray(t.lanes)) { this.say('That file isn’t a Threads timeline.'); return false; }
    this.undoStack.push(JSON.stringify(this.t));
    this.canUndo = true;
    this.t = normalizeV2(t);
    this.goTo(this.firstBusyDay());
    this.save();
    this.say(`Opened “${this.t.title}”. Undo goes back.`);
    return true;
  }

  fileText(format: 'v2' | 'v1' = 'v2') {
    return JSON.stringify(format === 'v1' ? toV1(this.t) : this.t, null, 1);
  }
}
