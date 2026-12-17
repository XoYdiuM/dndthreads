// Dev kit suite 1 (test.cjs), rewritten against fixture() so it needs no campaign seed.
// One scenario in order: view, follow, edit, lanes, days, add an event, connections,
// undo, save, export, publish, republished page, import, escaping.
import { describe, it, expect, beforeAll } from 'vitest';
import { boot, fixture, tick } from './helpers.js';

describe('basics (dev kit suite 1)', () => {
  const store = {};
  let p, $, $$, w, click;
  const set = (sel, v) => {
    const i = $('#edForm ' + sel);
    i.dispatchEvent(new w.Event('focus'));
    i.value = v;
    i.dispatchEvent(new w.Event(i.tagName === 'SELECT' ? 'change' : 'input'));
  };

  beforeAll(async () => {
    p = await boot({ seed: fixture(), store, claude: true });
    ({ $, $$, w, click } = p);
  });

  it('loads the seed timeline, with publish for the owner', () => {
    expect($('h1').textContent).toBe('Fixture');
    expect($$('#tl .node')).toHaveLength(7);
    expect($('#pubBtn')).toBeTruthy();
  });

  it('clicking a node shows its day', async () => {
    click(p.node(/Day 3, Alpha/)); await tick(10);
    expect($('#panel h2').textContent).toBe('Day 3');
  });

  it('follow finds a word and highlights it', async () => {
    const f = $('#fol');
    f.value = 'Comet'; f.dispatchEvent(new w.Event('input')); await tick(300);
    expect($('#found').textContent).toMatch(/Mentioned on 1 day: 2/);
    click(p.node(/Day 2, World/)); await tick(10);
    expect($$('#panel mark').length).toBeGreaterThan(0);
    f.value = ''; f.dispatchEvent(new w.Event('input')); await tick(300);
  });

  it('edit mode shows a clickable cell for every lane and day', async () => {
    click($('#editBtn')); await tick(10);
    expect($('#editBtn').textContent).toBe('Done editing');
    expect($$('#tl .cell')).toHaveLength(3 * 10);
  });

  it('adds a lane and renames it live', async () => {
    $('#settingsBox details').open = true;
    click($('#addLane')); await tick(10);
    expect($$('#laneTbl .r')).toHaveLength(4);
    const name = $$('#laneTbl .r')[3].querySelector('[data-f=name]');
    name.dispatchEvent(new w.Event('focus')); name.value = 'Omens'; name.dispatchEvent(new w.Event('input'));
    expect($$('#laneLabels span').some((s) => s.textContent === 'Omens')).toBe(true);
  });

  it('raises the day count with the buttons', async () => {
    click($('#add5')); await tick(10); click($('#add1')); await tick(10);
    expect($('#tl').getAttribute('aria-label')).toMatch(/1 to 16/);
  });

  it('clicking an empty cell selects the day and marks the spot, without adding an event', async () => {
    const before = $$('#tl .node').length;
    click(p.cell(3, 8)); await tick(10);
    expect($('#panel h2').textContent).toBe('Day 8');
    expect($$('#tl .node')).toHaveLength(before);
    expect($('#tl .pendmark')).toBeTruthy();
    const pick = $('.laneblk.pick').textContent;
    expect(pick).toMatch(/Omens/);
    expect(pick).toMatch(/Add an event here/);
  });

  it('Add an event here opens the editor, and the preview follows the fields', async () => {
    click($('.laneblk.pick [data-add]')); await tick(10);
    expect($('#panel h2').textContent).toBe('Editing');
    set('[data-f=title]', 'A light in the north');
    set('[data-f=beats]', 'It grows\nThe watch is doubled');
    set('[data-f=quotes]', 'Ann | I have a bad feeling about this');
    set('[data-f=secret]', 'It is actually a ship');
    expect($('#edPrev').textContent).toMatch(/A light in the north/);
    expect($('#edPrev').textContent).toMatch(/Private note/);
  });

  it('refuses a move onto an occupied slot and allows a free one', async () => {
    set('[data-f=lane]', $$('#edForm [data-f=lane] option')[0].value);
    set('[data-f=day]', '1');
    expect($('#edErr').hidden).toBe(false);
    set('[data-f=day]', '2');
    expect($('#edErr').hidden).toBe(true);
    click($('#edDone')); await tick(10);
  });

  it('adds a connection, and undo removes it', async () => {
    click($('#addX')); await tick(10);
    const n = $$('#panel [data-x]').length;
    expect(n).toBeGreaterThanOrEqual(1);
    click($('#undoBtn')); await tick(10);
    expect($$('#panel [data-x]')).toHaveLength(n - 1);
  });

  it('saves to browser storage, private note included', async () => {
    await tick(500);
    const tl = p.saved().timelines[0];
    expect(tl.lanes).toHaveLength(4);
    expect(tl.dayCount).toBe(16);
    expect(tl.events.some((e) => e.title === 'A light in the north' && e.secret)).toBe(true);
  });

  it('export uses downloads.save', async () => {
    click($('#expBtn')); await tick(10); click($('#xGo')); await tick(20);
    expect(p.host.saved.some((s) => s.filename === 'fixture.json')).toBe(true);
  });

  it('publish sends a full document without private notes', async () => {
    click($('#pubBtn')); await tick(10); click($('#pGo')); await tick(20);
    const doc = p.host.published;
    expect(doc && doc.startsWith('<!doctype html>')).toBe(true);
    expect(doc).not.toMatch(/actually a ship/);
    expect(doc).not.toMatch(/hidden truth/);
    expect(doc).toMatch(/A light in the north/);
  });

  it('the published page boots and carries the data', async () => {
    const q = await boot({ html: p.host.published, store });
    expect(q.$('h1').textContent).toBe('Fixture');
    expect(q.d.getElementById('seed').textContent).toMatch(/A light in the north/);
  });

  describe('a fresh visitor to the published page', () => {
    let q;
    beforeAll(async () => { q = await boot({ html: p.host.published }); });

    it('sees the published lanes', () => {
      expect(q.$$('#laneLabels span')).toHaveLength(4);
    });

    it('can paste a file to import it, and events on missing lanes are dropped', async () => {
      click(q.$('#impBtn')); await tick(10);
      q.$('#iText').value = JSON.stringify({ format: 'threads-timeline', title: 'Pasted campaign', lanes: [{ id: 'a', name: 'Heroes' }], events: [{ lane: 'a', day: 3, title: 'Ambush', beats: ['Goblins'] }, { lane: 'zzz', day: 1, title: 'orphan' }] });
      click(q.$('#iGo')); await tick(20);
      expect(q.$('h1').textContent).toBe('Pasted campaign');
      expect(q.$$('#tl .node')).toHaveLength(1);
    });

    it('a bad file gives a readable error', async () => {
      click(q.$('#impBtn')); await tick(10);
      q.$('#iText').value = '{nope'; click(q.$('#iGo')); await tick(10);
      expect(q.$('#iErr').hidden).toBe(false);
    });

    it('imported text is escaped, not run', async () => {
      q.$('#iText').value = JSON.stringify({ title: '<img src=x onerror=alert(1)>', lanes: [{ id: 'a', name: '<b>x</b>' }], events: [{ lane: 'a', day: 1, title: '<script>bad</script>' }] });
      click(q.$('#iGo')); await tick(20);
      expect(q.$('h1 img')).toBeNull();
      expect(q.$('h1').textContent).toContain('<img');
    });

    it('export falls back to copyable text without downloads', async () => {
      click(q.$('#expBtn')); await tick(10); click(q.$('#xGo')); await tick(10);
      expect(q.$('#xTxt')).toBeTruthy();
    });
  });
});
