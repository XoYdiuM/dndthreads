// @vitest-environment jsdom
// The Threads 2 day view: what it shows, and the ways to change things in it.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { normalizeV2 } from '@core/v2/index.ts';
import { Store } from '../src/lib/store.svelte';
import App from '../src/App.svelte';
import { fixture } from '../../../test/fixture.js';

let store: Store;
beforeEach(() => {
  localStorage.clear();
  store = new Store(normalizeV2(fixture()));
  store.goTo(3);
  store.view = 'day';
  // jsdom lacks these
  (Element.prototype as any).setPointerCapture ??= () => {};
  (Element.prototype as any).releasePointerCapture ??= () => {};
  (HTMLDialogElement.prototype as any).showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  (HTMLDialogElement.prototype as any).close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); };
});
afterEach(() => cleanup());

const card = (title: string) => screen.getByText(title).closest('[data-card]') as HTMLElement;
const cell = (lane: string, time: string, branch = '') =>
  document.querySelector(`[data-drop="cell"][data-lane="${lane}"][data-branch="${branch}"][data-time="${time}"]`) as HTMLElement;
const pointer = (type: string, x: number, y: number) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.assign(e, { pointerId: 1, pointerType: 'mouse' });
  return e;
};

describe('the day view', () => {
  it('shows every lane for the day, with its events and who’s there', () => {
    render(App, { store });
    expect(screen.getByRole('heading', { name: 'Fixture' })).toBeTruthy();
    expect(within(cell('A', 'anytime')).getByText('Alpha storm')).toBeTruthy();
    expect(within(cell('B', 'anytime')).getByText('Beta meets Cara')).toBeTruthy();
    expect(screen.getByLabelText('With Beta').textContent).toMatch(/Bo.*Cara.*Dov/s);
  });

  it('the arrows change the day', async () => {
    render(App, { store });
    await fireEvent.click(screen.getByLabelText('Next day'));
    expect(store.day).toBe(4);
  });

  it('quick add puts a new event in the slot you chose', async () => {
    render(App, { store });
    await fireEvent.click(screen.getByLabelText('Add an event: Alpha, Evening'));
    const input = screen.getByLabelText('New event title') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'Campfire' } });
    await fireEvent.submit(input.closest('form')!);
    expect(within(cell('A', 'evening')).getByText('Campfire')).toBeTruthy();
    expect(store.t.events.find((e) => e.title === 'Campfire')).toMatchObject({ lane: 'A', day: 3, time: 'evening' });
  });

  it('dragging an event to another lane and time moves it', async () => {
    render(App, { store });
    const target = cell('B', 'night');
    document.elementFromPoint = () => target;
    const c = card('Alpha storm');
    c.dispatchEvent(pointer('pointerdown', 10, 10));
    c.dispatchEvent(pointer('pointermove', 40, 60));
    await tick();
    expect(target.classList.contains('over')).toBe(true);
    c.dispatchEvent(pointer('pointerup', 40, 60));
    await tick();
    expect(store.t.events.find((e) => e.id === 'a3')).toMatchObject({ lane: 'B', time: 'night' });
    expect(within(cell('B', 'night')).getByText('Alpha storm')).toBeTruthy();
  });

  it('a refused drop says why and changes nothing', async () => {
    render(App, { store });
    store.edit((t) => { t.branches.push({ id: 'g', lane: 'B', name: 'Scouts', from: 7, to: 8 }); });
    const fake = document.createElement('div');
    Object.assign(fake.dataset, { drop: 'cell', key: 'x', lane: 'B', branch: 'g', time: 'anytime' });
    document.body.appendChild(fake);
    document.elementFromPoint = () => fake;
    const c = card('Alpha storm');
    c.dispatchEvent(pointer('pointerdown', 10, 10));
    c.dispatchEvent(pointer('pointermove', 40, 60));
    c.dispatchEvent(pointer('pointerup', 40, 60));
    await tick();
    expect(store.t.events.find((e) => e.id === 'a3')).toMatchObject({ lane: 'A' });
    expect(screen.getByRole('status').textContent).toBe('Scouts isn’t split off on that day.');
    expect(store.canUndo).toBe(true); // only the branch edit above
  });

  it('Move to… does the same without dragging (phones, keyboards)', async () => {
    render(App, { store });
    await fireEvent.click(within(card('Alpha storm')).getByRole('button', { name: /Alpha storm/ }));
    await fireEvent.click(screen.getByRole('button', { name: 'Move to…' }));
    await fireEvent.change(screen.getByLabelText('Time of day'), { target: { value: 'dawn' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    expect(store.t.events.find((e) => e.id === 'a3')?.time).toBe('dawn');
  });

  it('editing a card saves, and Undo puts it back', async () => {
    render(App, { store });
    await fireEvent.click(within(card('Alpha storm')).getByRole('button', { name: /Alpha storm/ }));
    await fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Great storm' } });
    expect(store.t.events.find((e) => e.id === 'a3')?.title).toBe('Great storm');
    expect(JSON.parse(localStorage.getItem('threads2-timeline')!).events.find((e: any) => e.id === 'a3').title).toBe('Great storm');
    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(store.t.events.find((e) => e.id === 'a3')?.title).toBe('Alpha storm');
  });

  it('Split up… makes groups and puts people in them', async () => {
    store.goTo(6);
    render(App, { store });
    const alphaHead = document.querySelector('.head[data-lane="A"]') as HTMLElement;
    await fireEvent.click(within(alphaHead).getByRole('button', { name: 'Split up…' }));
    const dlg = screen.getByRole('dialog');
    await fireEvent.input(within(dlg).getByLabelText('Group 1'), { target: { value: 'Harbor' } });
    await fireEvent.input(within(dlg).getByLabelText('Group 2'), { target: { value: 'Hill' } });
    await fireEvent.change(within(dlg).getByLabelText(/^Eve/), { target: { value: '1' } });
    await fireEvent.click(within(dlg).getByRole('button', { name: 'Split up' }));
    const group = (name: string) => [...document.querySelectorAll('.head[data-lane="A"]')].find((h) => h.querySelector('.group')?.textContent === name) as HTMLElement;
    expect(group('Harbor')).toBeTruthy();
    expect(within(group('Hill')).getByLabelText('With Hill').textContent).toMatch(/^Eve/);
  });
});
