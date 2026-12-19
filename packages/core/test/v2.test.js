// Format v2: migration, many events per day, groups (branches), the day view, checks,
// and export back to v1. The "split day" fixture mirrors a real pattern with made-up names:
// a party splits into two groups for a day, each busy from morning to night, then rejoins.
import { describe, it, expect } from 'vitest';
import * as v1 from '../src/index.js';
import * as v2 from '../src/v2/index.ts';
import { fixture } from '../../../test/fixture.js';

const ev = (t, id) => t.events.find((e) => e.id === id);
const char = (t, name) => t.characters.find((c) => c.name === name);
const titles = (list) => list.map((e) => e.title);

/** Alpha splits on day 5 into Harbor (Ann) and Hill (Eve), and rejoins on day 6. Bo is with Beta by then. */
function splitDay() {
  const t = v2.normalizeV2(fixture());
  const [harbor, hill] = v2.splitLane(t, 'A', 5, ['Harbor group', 'Hill group'], 5);
  v2.assignToBranch(t, char(t, 'Ann').id, 'A', harbor.id);
  v2.assignToBranch(t, char(t, 'Eve').id, 'A', hill.id);
  const add = (branch, time, title, extra = {}) => Object.assign(v2.addEvent(t, { lane: 'A', day: 5, branch: branch.id, time, title }), extra);
  add(harbor, 'morning', 'Search the ships');
  add(harbor, 'afternoon', 'Fight on the docks', { quotes: [{ who: 'Ann', text: 'Onward' }] });
  add(harbor, undefined, 'Rain all day');
  add(hill, 'morning', 'Climb', { beats: [{ text: 'Eve and Bo reach the top', who: ['Eve', 'Bo'] }] });
  add(hill, 'evening', 'The shrine', { where: 'Hill Shrine' });
  return { t, harbor, hill };
}

describe('migrating v1 files', () => {
  it('a v1 file loads as v2 with nothing lost', () => {
    const t = v2.normalizeV2(fixture());
    expect(t.version).toBe(2);
    expect(t.events).toHaveLength(7);
    expect(ev(t, 'a1').beats).toEqual([{ text: 'Pack' }, { text: 'Sail' }]);
    expect(ev(t, 'a1').secret).toBe('hidden truth');
    expect(t.events.every((e) => e.order === 0)).toBe(true);
    expect(t.branches).toEqual([]);
    expect(char(t, 'Bo').memberships).toHaveLength(2);
  });

  it('exporting back to v1 gives the same timeline as loading the v1 file', () => {
    const strip = (t) => { delete t.updated; delete t.publishedAt; return t; };
    expect(strip(v1.normalize(v2.toV1(v2.normalizeV2(fixture()))))).toEqual(strip(v1.normalize(fixture())));
  });
});

describe('loading v2 files', () => {
  it('keeps several events in the same lane and day, in order', () => {
    const t = v2.normalizeV2({ lanes: [{ id: 'a', name: 'A' }], events: [
      { id: 'x', lane: 'a', day: 2, order: 1, title: 'Second' },
      { id: 'y', lane: 'a', day: 2, order: 0, title: 'First' },
    ] });
    expect(titles(v2.eventsOn(t, 'a', 2))).toEqual(['First', 'Second']);
  });

  it('keeps structured beats and drops what doesn’t fit', () => {
    const t = v2.normalizeV2({
      lanes: [{ id: 'a', name: 'A' }],
      branches: [{ id: 'g', lane: 'a', name: 'Group', from: 3, to: 4 }],
      events: [
        { id: 'in', lane: 'a', day: 3, branch: 'g', time: 'night', title: 'In group', beats: [{ text: 'Hi', who: ['Ann'], where: 'Dock', time: 'dawn' }, '  plain  '] },
        { id: 'out', lane: 'a', day: 9, branch: 'g', time: 'teatime', title: 'Group over' },
        { id: 'in', lane: 'a', day: 1, title: 'Same id' },
      ],
    });
    expect(ev(t, 'in')).toMatchObject({ branch: 'g', time: 'night', beats: [{ text: 'Hi', who: ['Ann'], where: 'Dock', time: 'dawn' }, { text: 'plain' }] });
    expect(ev(t, 'out').branch).toBeUndefined();
    expect(ev(t, 'out').time).toBeUndefined();
    expect(new Set(t.events.map((e) => e.id)).size).toBe(3);
  });

  it('keeps an alias list, lower-cased', () => {
    const t = v2.normalizeV2({ lanes: [{ id: 'a', name: 'A' }], aliases: { 'Hill Shrine': 'Hill Temple', same: 'same' } });
    expect(t.aliases).toEqual({ 'hill shrine': 'Hill Temple' });
  });
});

describe('adding and moving events (drag and drop)', () => {
  const day = () => {
    const t = v2.normalizeV2(fixture());
    for (const n of ['One', 'Two', 'Three']) v2.addEvent(t, { lane: 'B', day: 8, title: n });
    return t;
  };
  const id = (t, title) => t.events.find((e) => e.title === title).id;

  it('new events go at the end of their day', () => {
    expect(titles(v2.eventsOn(day(), 'B', 8))).toEqual(['One', 'Two', 'Three']);
  });

  it('reordering within a day', () => {
    const t = day();
    expect(v2.moveEvent(t, id(t, 'Three'), { index: 0 }).ok).toBe(true);
    expect(titles(v2.eventsOn(t, 'B', 8))).toEqual(['Three', 'One', 'Two']);
    expect(v2.eventsOn(t, 'B', 8).map((e) => e.order)).toEqual([0, 1, 2]);
  });

  it('giving an event a time of day sorts it after untimed ones, and closes the gap it left', () => {
    const t = day();
    v2.moveEvent(t, id(t, 'One'), { time: 'evening' });
    expect(titles(v2.eventsOn(t, 'B', 8))).toEqual(['Two', 'Three', 'One']);
    expect(ev(t, id(t, 'Two')).order).toBe(0);
  });

  it('moving to another lane and day', () => {
    const t = day();
    expect(v2.moveEvent(t, id(t, 'Two'), { lane: 'A', day: 9, time: 'night' }).ok).toBe(true);
    expect(ev(t, id(t, 'Two'))).toMatchObject({ lane: 'A', day: 9, time: 'night', order: 0 });
  });

  it('a group only takes events on its days, and only from its own lane', () => {
    const { t, harbor } = splitDay();
    const e = id(t, 'Fight on the docks');
    expect(v2.moveEvent(t, e, { day: 6, branch: harbor.id })).toEqual({ ok: false, reason: 'Harbor group isn’t split off on that day.' });
    expect(v2.moveEvent(t, id(t, 'Beta camp'), { branch: harbor.id }).ok).toBe(false);
    expect(v2.moveEvent(t, e, { day: 6 }).ok).toBe(true);
    expect(ev(t, e).branch).toBeUndefined();
  });

  it('removing an event closes the gap', () => {
    const t = day();
    v2.removeEvent(t, id(t, 'One'));
    expect(v2.eventsOn(t, 'B', 8).map((e) => e.order)).toEqual([0, 1]);
  });
});

describe('groups (a lane splitting and rejoining)', () => {
  it('people put in a group leave the main track for its days and rejoin after', () => {
    const { t, harbor } = splitDay();
    expect(char(t, 'Ann').memberships).toEqual([
      { lane: 'A', from: 1, to: 4, note: '' },
      { lane: 'A', branch: harbor.id, from: 5, to: 5, note: '' },
      { lane: 'A', from: 6, to: null, note: '' },
    ]);
    expect(v2.membersOnTrack(t, 'A', 5, harbor.id).map((x) => x.c.name)).toEqual(['Ann']);
    expect(v2.assignToBranch(t, char(t, 'Bo').id, 'A', harbor.id)).toEqual({ ok: false, reason: 'Bo isn’t with that lane on that day.' });
    expect(v2.membersOnTrack(t, 'A', 6).map((x) => x.c.name)).toEqual(['Ann', 'Eve']);
  });

  it('ending a group early moves its later events and people back to the main track', () => {
    const t = v2.normalizeV2(fixture());
    const [g] = v2.splitLane(t, 'A', 4, ['Scouts']);
    v2.assignToBranch(t, char(t, 'Ann').id, 'A', g.id);
    const late = v2.addEvent(t, { lane: 'A', day: 8, branch: g.id, title: 'Late' });
    expect(late.branch).toBe(g.id);
    v2.endBranch(t, g.id, 6);
    expect(late.branch).toBeUndefined();
    expect(v2.membersOnTrack(t, 'A', 7).map((x) => x.c.name)).toContain('Ann');
    expect(v2.membersOnTrack(t, 'A', 6, g.id).map((x) => x.c.name)).toEqual(['Ann']);
  });

  it('removing a group returns everything to the main track', () => {
    const { t, harbor } = splitDay();
    v2.removeBranch(t, harbor.id);
    expect(t.events.some((e) => e.branch === harbor.id)).toBe(false);
    expect(char(t, 'Ann').memberships.some((m) => m.branch === harbor.id)).toBe(false);
  });
});

describe('the day view', () => {
  it('opens a split day as groups with events by time of day', () => {
    const { t } = splitDay();
    const alpha = v2.dayView(t, 5).lanes.find((l) => l.lane.id === 'A');
    expect(alpha.count).toBe(5);
    expect(alpha.tracks.map((x) => x.name)).toEqual(['Harbor group', 'Hill group']);
    const [harbor, hill] = alpha.tracks;
    expect(titles(harbor.rows.anytime)).toEqual(['Rain all day']);
    expect(titles(harbor.rows.morning)).toEqual(['Search the ships']);
    expect(titles(harbor.rows.afternoon)).toEqual(['Fight on the docks']);
    expect(harbor.people).toEqual(['Ann']);
    expect(titles(hill.rows.evening)).toEqual(['The shrine']);
    expect(hill.people).toEqual(['Eve']);
  });

  it('shows the main track alone on an ordinary day', () => {
    const { t } = splitDay();
    const alpha = v2.dayView(t, 6).lanes.find((l) => l.lane.id === 'A');
    expect(alpha.tracks.map((x) => x.name)).toEqual(['Alpha']);
    expect(titles(alpha.tracks[0].rows.anytime)).toEqual(['Alpha camp']);
  });

  it('finds days a lane has nothing for', () => {
    const t = v2.normalizeV2(fixture());
    expect(v2.emptyDays(t, 'A')).toEqual([2, 4, 5]);
  });
});

describe('checks', () => {
  it('flags repeated quotes, spelling variants, and people named where they aren’t', () => {
    const { t } = splitDay();
    t.aliases = { 'hill shrine': 'Hill Temple' };
    const issues = v2.lint(t);
    expect(issues.map((i) => i.kind).sort()).toEqual(['alias', 'duplicate-quote', 'not-with-lane']);
    expect(issues.find((i) => i.kind === 'not-with-lane').message).toBe('Day 5, Climb: Bo is named, but isn’t with Alpha (Hill group) that day.');
    expect(issues.find((i) => i.kind === 'alias').message).toBe('Day 5, The shrine: “Hill Shrine” is usually written “Hill Temple”.');
  });

  it('a clean timeline has no issues', () => {
    expect(v2.lint(v2.normalizeV2(fixture()))).toEqual([]);
  });
});

describe('exporting a split day to v1', () => {
  it('becomes one event per lane and day, with beats labeled by group and time', () => {
    const { t } = splitDay();
    const out = v1.normalize(v2.toV1(t));
    const d5 = out.events.filter((e) => e.lane === 'A' && e.day === 5);
    expect(d5).toHaveLength(1);
    expect(d5[0].beats).toEqual([
      'Harbor group: Rain all day',
      'Harbor group, Morning: Search the ships',
      'Harbor group, Afternoon: Fight on the docks',
      'Hill group, Morning: Climb',
      'Eve and Bo reach the top',
      'Hill group, Evening: The shrine',
    ]);
    expect(char(out, 'Ann').memberships).toEqual([{ lane: 'A', from: 1, to: null, note: '' }]);
  });
});
