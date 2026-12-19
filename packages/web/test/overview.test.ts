// @vitest-environment jsdom
// The overview (every lane across every day) and the color theme.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { normalizeV2, addEvent } from '@core/v2/index.ts';
import { Store } from '../src/lib/store.svelte';
import App from '../src/App.svelte';
import { fixture } from '../../../test/fixture.js';

let store: Store;
beforeEach(() => {
  localStorage.clear();
  store = new Store(normalizeV2(fixture()));
  (Element.prototype as any).setPointerCapture ??= () => {};
  (Element.prototype as any).releasePointerCapture ??= () => {};
  (Element.prototype as any).scrollIntoView ??= () => {};
});
afterEach(() => cleanup());

const ovcell = (lane: string, day: number) => document.querySelector(`.ovcell[data-lane="${lane}"][data-day="${day}"]`) as HTMLElement;
const pointer = (type: string, x: number, y: number) => Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId: 1, pointerType: 'mouse' });

describe('the overview', () => {
  it('opens by default, with every lane across every day', () => {
    render(App, { store });
    expect(store.view).toBe('overview');
    expect(document.querySelectorAll('.lanehead')).toHaveLength(3);
    expect(document.querySelectorAll('.dayhead')).toHaveLength(10);
    expect(within(ovcell('A', 3)).getByText('Alpha storm')).toBeTruthy();
    expect(within(ovcell('W', 2)).getByText('Comet')).toBeTruthy();
  });

  it('a busy day shows its first events and how many more', () => {
    for (const n of ['One', 'Two', 'Three', 'Four']) addEvent(store.t, { lane: 'B', day: 8, title: n });
    render(App, { store });
    expect(within(ovcell('B', 8)).getByRole('button', { name: '+1 more' })).toBeTruthy();
  });

  it('choosing a day opens it in a side panel, keeping the calendar', async () => {
    render(App, { store });
    await fireEvent.click(document.querySelector('[data-dayhead="3"]')!);
    expect(store.view).toBe('overview');
    expect(store.panel).toBe(true);
    const panel = screen.getByRole('complementary', { name: 'Day 3' });
    expect(within(panel).getByText('Alpha storm')).toBeTruthy();
    expect(within(panel).getByText('Beta meets Cara')).toBeTruthy();
    expect(document.querySelectorAll('.lanehead')).toHaveLength(3);
    expect(ovcell('A', 3).classList.contains('selcol')).toBe(true);
  });

  it('the panel steps through days, closes with Esc, and opens the full view', async () => {
    render(App, { store });
    await fireEvent.click(document.querySelector('[data-dayhead="3"]')!);
    await fireEvent.click(within(screen.getByRole('complementary')).getByLabelText('Next day'));
    expect(screen.getByRole('complementary', { name: 'Day 4' })).toBeTruthy();
    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(store.day).toBe(5);
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary')).toBeNull();
    await fireEvent.click(document.querySelector('[data-dayhead="6"]')!);
    await fireEvent.click(screen.getByRole('button', { name: 'Full view' }));
    expect(store.view).toBe('day');
    expect(store.day).toBe(6);
  });

  it('drag from the panel onto another day in the calendar', async () => {
    render(App, { store });
    await fireEvent.click(document.querySelector('[data-dayhead="3"]')!);
    const target = ovcell('A', 7);
    document.elementFromPoint = () => target;
    const c = within(screen.getByRole('complementary')).getByText('Alpha storm').closest('[data-card]') as HTMLElement;
    c.dispatchEvent(pointer('pointerdown', 900, 200));
    c.dispatchEvent(pointer('pointermove', 300, 200));
    c.dispatchEvent(pointer('pointerup', 300, 200));
    await tick();
    expect(store.t.events.find((e) => e.id === 'a3')).toMatchObject({ lane: 'A', day: 7 });
    expect(store.panel).toBe(true);
  });

  it('drag from the calendar into a time slot in the panel', async () => {
    render(App, { store });
    await fireEvent.click(document.querySelector('[data-dayhead="3"]')!);
    const chip = within(ovcell('W', 2)).getByText('Comet').closest('button')!;
    chip.dispatchEvent(pointer('pointerdown', 100, 300));
    chip.dispatchEvent(pointer('pointermove', 140, 300));
    await tick(); // empty times appear in the panel while dragging
    const slot = document.querySelector('.panel [data-drop="cell"][data-lane="W"][data-time="night"]') as HTMLElement;
    expect(slot).toBeTruthy();
    document.elementFromPoint = () => slot;
    chip.dispatchEvent(pointer('pointermove', 900, 300));
    chip.dispatchEvent(pointer('pointerup', 900, 300));
    await tick();
    expect(store.t.events.find((e) => e.id === 'w2')).toMatchObject({ day: 3, time: 'night' });
  });

  it('the panel adds an event at a chosen time', async () => {
    render(App, { store });
    await fireEvent.click(document.querySelector('[data-dayhead="3"]')!);
    const panel = screen.getByRole('complementary');
    await fireEvent.click(within(panel).getByLabelText('Add an event: Beta, Evening'));
    const input = within(panel).getByLabelText('New event title') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'Supper' } });
    await fireEvent.submit(input.closest('form')!);
    expect(store.t.events.find((e) => e.title === 'Supper')).toMatchObject({ lane: 'B', day: 3, time: 'evening' });
  });

  it('marks days a party has nothing for', () => {
    render(App, { store });
    expect(ovcell('A', 2).classList.contains('gap')).toBe(true);
    expect(ovcell('A', 3).classList.contains('gap')).toBe(false);
  });

  it('dragging an event to another day and party moves it', async () => {
    render(App, { store });
    const target = ovcell('B', 5);
    document.elementFromPoint = () => target;
    const chip = within(ovcell('A', 3)).getByText('Alpha storm').closest('button')!;
    chip.dispatchEvent(pointer('pointerdown', 5, 5));
    chip.dispatchEvent(pointer('pointermove', 60, 40));
    chip.dispatchEvent(pointer('pointerup', 60, 40));
    await tick();
    expect(store.t.events.find((e) => e.id === 'a3')).toMatchObject({ lane: 'B', day: 5 });
    expect(store.view).toBe('overview');
  });
});

describe('colors', () => {
  it('dark by default; the switch changes it and remembers', async () => {
    render(App, { store });
    await tick();
    expect(document.documentElement.dataset.theme).toBe('dark');
    await fireEvent.click(screen.getByRole('button', { name: 'Switch to light colors' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(JSON.parse(localStorage.getItem('threads2-prefs')!).theme).toBe('light');
    expect(new Store(normalizeV2(fixture())).theme).toBe('light');
  });
});

describe('scrolling the overview on desktop', () => {
  const sized = () => {
    const ov = document.querySelector('.ov') as HTMLElement;
    Object.defineProperty(ov, 'scrollWidth', { value: 2000, configurable: true });
    Object.defineProperty(ov, 'clientWidth', { value: 800, configurable: true });
    ov.scrollLeft = 0;
    return ov;
  };

  it('the mouse wheel scrolls sideways, and leaves the page alone at the end', () => {
    render(App, { store });
    const ov = sized();
    const w1 = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    ov.dispatchEvent(w1);
    expect(ov.scrollLeft).toBe(120);
    expect(w1.defaultPrevented).toBe(true);
    ov.scrollLeft = 1200;
    const w2 = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    ov.dispatchEvent(w2);
    expect(w2.defaultPrevented).toBe(false);
  });

  it('dragging an empty spot pans', () => {
    render(App, { store });
    const ov = sized();
    ov.scrollLeft = 500;
    const cell = ovcell('A', 5);
    cell.dispatchEvent(pointer('pointerdown', 400, 100));
    cell.dispatchEvent(pointer('pointermove', 300, 100));
    cell.dispatchEvent(pointer('pointerup', 300, 100));
    expect(ov.scrollLeft).toBe(600);
    expect(store.t.events.find((e) => e.id === 'a3')).toMatchObject({ lane: 'A', day: 3 });
  });
});
