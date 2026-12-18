// Unit tests for packages/core: the model with no DOM. Uses the shared fixture.
import { describe, it, expect } from 'vitest';
import * as core from '../src/index.js';
import { fixture } from '../../../test/fixture.js';

const tl = (over) => core.normalize(fixture(over));
const ev = (t, id) => t.events.find((e) => e.id === id);
const char = (t, name) => t.characters.find((c) => c.name === name);

describe('normalize', () => {
  it('keeps a valid v1 file intact', () => {
    const t = tl();
    expect(t.title).toBe('Fixture');
    expect(t.lanes.map((l) => l.id)).toEqual(['A', 'B', 'W']);
    expect(t.events).toHaveLength(7);
    expect(ev(t, 'a1').beats).toEqual(['Pack', 'Sail']);
    expect(ev(t, 'a1').status).toBe('confirmed');
    expect(t.dayCount).toBe(10);
  });

  it('drops events on missing lanes, bad days and duplicate slots, and fixes unknown statuses', () => {
    const t = core.normalize({
      lanes: [{ id: 'a', name: 'Heroes' }],
      events: [
        { id: 'e1', lane: 'a', day: 2, title: 'Kept', status: 'weird', beats: ['  trimmed  ', ''] },
        { id: 'e2', lane: 'a', day: 2, title: 'Same slot' },
        { id: 'e3', lane: 'zzz', day: 1, title: 'Orphan' },
        { id: 'e4', lane: 'a', day: 0, title: 'No day' },
      ],
    });
    expect(t.events.map((e) => e.id)).toEqual(['e1']);
    expect(t.events[0].status).toBe('confirmed');
    expect(t.events[0].beats).toEqual(['trimmed']);
  });

  it('turns older cast lists into stints starting at the lane’s first event', () => {
    const t = core.normalize({ lanes: [{ id: 'p', name: 'Heroes', cast: ['Ada'] }], events: [{ lane: 'p', day: 4, title: 'X' }] });
    expect(char(t, 'Ada').memberships).toEqual([{ lane: 'p', from: 4, to: null, note: '' }]);
  });

  it('raises the day count to cover everything', () => {
    const t = tl({ dayCount: 3 });
    expect(t.dayCount).toBe(6);
  });

  it('moves events inside a slow span to the first day of their block', () => {
    const t = tl({ spans: [{ id: 's', lane: 'A', from: 4, to: 7, flux: { mode: 'slow', n: 2 } }], events: [{ id: 'x', lane: 'A', day: 5, title: 'Inside' }] });
    expect(ev(t, 'x').day).toBe(4);
  });
});

describe('flux', () => {
  const t = tl({ spans: [
    { id: 'slow', lane: 'A', from: 4, to: 6, flux: { mode: 'slow', n: 2 } },
    { id: 'fast', lane: 'B', from: 7, to: 8, flux: { mode: 'fast', n: 3 } },
  ] });

  it('blockOf finds the block a day belongs to in a slow span', () => {
    expect(core.blockOf(t, 'A', 5)).toMatchObject({ start: 4, end: 5 });
    expect(core.blockOf(t, 'A', 6)).toMatchObject({ start: 6, end: 6 });
    expect(core.blockOf(t, 'A', 3)).toBeNull();
    expect(core.laneDay(t, 'A', 5)).toBe(4);
  });

  it('fastSlots counts the spots per day in a fast span', () => {
    expect(core.fastSlots(t, 'B', 7)).toBe(3);
    expect(core.fastSlots(t, 'B', 6)).toBe(1);
  });

  it('parseFlux rejects bad input and clamps n', () => {
    expect(core.parseFlux({ mode: 'sideways' })).toBeNull();
    expect(core.parseFlux({ mode: 'fast', n: 50 }).n).toBe(12);
  });
});

describe('roster', () => {
  const t = tl();

  it('membersOn lists who is with a lane on a day', () => {
    expect(core.membersOn(t, 'A', 3).map((x) => x.c.name)).toEqual(['Ann', 'Bo']);
    expect(core.membersOn(t, 'A', 6).map((x) => x.c.name)).toEqual(['Ann', 'Eve']);
  });

  it('an open stint ends at the lane’s “now”', () => {
    expect(core.memberEnd(t, char(t, 'Ann').memberships[0])).toBe(6);
  });

  it('stintText describes a stint in words, using the day label', () => {
    expect(core.stintText(t, char(t, 'Bo').memberships[0])).toBe('Alpha, days 1 to 3');
    expect(core.stintText(t, char(t, 'Eve').memberships[0])).toBe('Alpha, days 1 to 2 (scouts ahead)');
    expect(core.stintText({ ...t, dayLabel: 'Session' }, char(t, 'Cara').memberships[0])).toBe('Beta from session 3');
  });

  it('rosterOn splits people staying from people leaving that day', () => {
    const r = core.rosterOn(t, 'B', 3);
    expect(r.dep.map((x) => x.c.name)).toEqual(['Dov']);
    expect(r.stay.map((x) => x.c.name)).toEqual(['Bo', 'Cara']);
    expect(core.departureOf(t, char(t, 'Dov'), char(t, 'Dov').memberships[0], 3)).toBe('dies');
  });

  it('moveChar moves someone to another lane on a day', () => {
    const t2 = tl(), ann = char(t2, 'Ann');
    expect(core.moveChar(ann, ann.memberships[0], 4, 'B')).toBe(true);
    expect(ann.memberships).toEqual([
      { lane: 'A', from: 1, to: 4, note: '' },
      { lane: 'B', from: 4, to: null, note: '' },
    ]);
  });
});

describe('days', () => {
  it('shiftFrom moves everything from a day onward on every lane', () => {
    const t = tl();
    core.shiftFrom(t, 3, 1);
    expect(ev(t, 'a1').day).toBe(1);
    expect(ev(t, 'w2').day).toBe(2);
    expect(ev(t, 'a3').day).toBe(4);
    expect(ev(t, 'b3').day).toBe(4);
    expect(t.crossings[0].from.day).toBe(4);
    expect(t.dayNotes).toEqual({ 2: 'A quiet day' });
    expect(char(t, 'Cara').memberships[0].from).toBe(4);
    expect(t.lanes[0].now).toBe(7);
    expect(t.dayCount).toBe(11);
  });

  it('shiftLane moves only one lane', () => {
    const t = tl();
    core.shiftLane(t, 'A', 3, 1);
    expect(ev(t, 'a3').day).toBe(4);
    expect(ev(t, 'a6').day).toBe(7);
    expect(ev(t, 'b3').day).toBe(3);
    expect(t.crossings[0].from.day).toBe(4);
    expect(t.crossings[0].to.day).toBe(3);
    expect(char(t, 'Bo').memberships[0].to).toBe(4);
    expect(t.lanes.find((l) => l.id === 'B').now).toBe(6);
  });
});

describe('diffTimelines', () => {
  const mine = tl();
  const theirs = tl();
  ev(theirs, 'a1').beats.push('Wave goodbye');
  ev(theirs, 'a1').secret = 'their secret';
  theirs.lanes.push({ id: 'N', name: 'Omens', color: '#6B7A3A', now: null, roster: false });
  theirs.events.push({ ...ev(theirs, 'w2'), id: 'n1', lane: 'N', day: 4, title: 'Red sky', secret: 'theirs only' });
  theirs.events = theirs.events.filter((e) => e.id !== 'b6');

  const items = core.diffTimelines(mine, theirs);
  const byLabel = (re) => items.find((i) => re.test(i.label));

  it('lists new lanes, new events and changed events, and never deletions', () => {
    expect(byLabel(/New lane: Omens/)).toBeTruthy();
    expect(byLabel(/Red sky/).needs).toEqual(['lane:N']);
    expect(byLabel(/Alpha sets out/).detail).toBe('adds 1 beat');
    expect(items.some((i) => /Beta camp/.test(i.label))).toBe(false);
  });

  it('applying the items brings changes in without anyone’s private notes', () => {
    const t = core.clone(mine);
    for (const i of items) i.apply(t);
    expect(ev(t, 'a1').beats).toContain('Wave goodbye');
    expect(ev(t, 'a1').secret).toBe('hidden truth');
    expect(ev(t, 'n1').secret).toBe('');
    expect(ev(t, 'b6')).toBeTruthy();
  });
});

describe('util', () => {
  it('stripSecrets clears private notes on a copy only', () => {
    const t = tl();
    expect(ev(core.stripSecrets(t), 'a1').secret).toBe('');
    expect(ev(t, 'a1').secret).toBe('hidden truth');
  });

  it('esc escapes HTML, slug makes file names', () => {
    expect(core.esc('<b a="1">&\'')).toBe('&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
    expect(core.slug('The Salt Road!')).toBe('the-salt-road');
  });
});
