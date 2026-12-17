// Dev kit suite 3 (test3.cjs), rewritten against fixture(): characters and stints,
// who's where, inserting and removing days, moving a character, legacy cast lists.
import { describe, it, expect, beforeAll } from 'vitest';
import { boot, fixture, tick } from './helpers.js';

const spans = [
  { id: 's1', lane: 'A', from: 4, to: 5, label: 'Fog', color: '#888888' },
  { id: 's2', lane: 'B', from: 7, to: 8, label: 'Fog', color: '#888888' },
];

describe('roster and days (dev kit suite 3)', () => {
  let p, $, $$, w, click;
  const follow = async (name) => { const f = $('#fol'); f.value = name; f.dispatchEvent(new w.Event('change')); await tick(20); return $('#found').textContent; };
  const select = async (re) => { click(p.node(re)); await tick(10); if ($('#edDone')) { click($('#edDone')); await tick(10); } };
  const spanRects = () => $$('#tl rect').filter((r) => /url\(#h/.test(r.getAttribute('fill') || ''));

  beforeAll(async () => {
    p = await boot({ seed: fixture({ spans }) });
    ({ $, $$, w, click } = p);
  });

  it('summarizes a character’s stints and draws their path across lanes', async () => {
    expect(await follow('Bo')).toMatch(/With Alpha, days 1 to 3, then Beta from day 3/);
    expect($$('#tl line[stroke-width="10"],#tl path[stroke-width="10"]')).toHaveLength(3);
    expect(await follow('Eve')).toMatch(/With Alpha, days 1 to 2 \(scouts ahead\), then Alpha from day 5/);
    await follow('');
  });

  it('who’s where on day 3: joins, moves and departures with their notes', async () => {
    await select(/Day 3, Beta/);
    const who = $('.roster').textContent;
    expect(who).toMatch(/Beta: .*Bo \(joins from Alpha\).*Cara \(joins\)/);
    expect(who).toMatch(/Bo \(to Beta\)/);
    expect(who).toMatch(/Dov \(dies\)/);
    expect(who).not.toMatch(/Eve/);
  });

  it('who’s where on day 6: Eve is back with Alpha', async () => {
    await select(/Day 6, Alpha/);
    expect($('.roster').textContent).toMatch(/Alpha: Ann, Eve/);
  });

  it('edit mode shows the day buttons and a + at the end', async () => {
    click($('#editBtn')); await tick(10);
    expect($('#add1') && $('#insD') && $('#rmD')).toBeTruthy();
    expect($$('#tl .node').find((g) => g.getAttribute('aria-label') === 'Add a day')).toBeTruthy();
  });

  it('Add a day and Add five raise the count', async () => {
    const count = () => +$('#tl').getAttribute('aria-label').match(/1 to (\d+)/)[1];
    click($('#add1')); await tick(10); expect(count()).toBe(11);
    click($('#add5')); await tick(10); expect(count()).toBe(16);
  });

  it('inserting a day shifts later events and stints, not earlier ones', async () => {
    await select(/Day 3, Beta/);
    click($('#insD')); await tick(10);
    expect(p.node(/Day 4, Beta: Beta meets Cara/)).toBeTruthy();
    expect(p.node(/Day 2, World: Comet/)).toBeTruthy();
    expect(p.node(/Day 1, Alpha: Alpha sets out/)).toBeTruthy();
    expect(await follow('Cara')).toMatch(/Beta from day 4/);
    await follow('');
  });

  it('removing the inserted day shifts everything back', async () => {
    await select(/Day 2, World/);
    click($('#nextD')); await tick(10);
    click($('#rmD')); await tick(5);
    if ($('#cYes')) { click($('#cYes')); await tick(10); }
    expect(p.node(/Day 3, Beta: Beta meets Cara/)).toBeTruthy();
    expect(await follow('Cara')).toMatch(/Beta from day 3/);
    await follow('');
  });

  it('spans are still drawn after the insert and removal', () => {
    expect(spanRects()).toHaveLength(2);
  });

  it('moving a character to another group on the selected day', async () => {
    $('#settingsBox details').open = true; $('#settingsBox').dataset.open = '1';
    await select(/Day 6, Alpha/);
    const row = () => $$('.char').find((r) => r.dataset.name === 'ann');
    click(row().querySelector('[data-move]')); await tick(10);
    const st = [...row().querySelectorAll('.st')];
    expect(st).toHaveLength(2);
    const sl = st[1].querySelector('select');
    sl.value = [...sl.options].find((o) => o.textContent === 'Beta').value;
    sl.dispatchEvent(new w.Event('change')); await tick(10);
    expect(await follow('Ann')).toMatch(/With Alpha, days 1 to 5, then Beta from day 6/);
  });

  it('undo restores the character', async () => {
    click($('#undoBtn')); await tick(10); click($('#undoBtn')); await tick(10);
    expect(await follow('Ann')).toMatch(/With Alpha from day 1\./);
  });

  it('adds a character, and stints are saved', async () => {
    click($('#addChar')); await tick(10);
    expect($$('.char').some((r) => r.dataset.name === 'new character')).toBe(true);
    await tick(500);
    const saved = p.saved().timelines[0];
    expect(saved.characters.find((c) => c.name === 'Bo').memberships).toHaveLength(2);
  });

  it('older files with cast lists convert to stints', async () => {
    click($('#impBtn')); await tick(10);
    $('#iText').value = JSON.stringify({ title: 'Old format', lanes: [{ id: 'p', name: 'Heroes', cast: ['Ada', 'Bo'] }], events: [{ lane: 'p', day: 4, title: 'X' }] });
    click($('#iGo')); await tick(20);
    expect(await follow('Ada')).toMatch(/With Heroes from day 4/);
  });
});
