// Drag and drop for mouse and touch, with pointer events.
// Mouse: drag starts after a few pixels of movement. Touch and pen: hold ~300 ms to pick
// up, so ordinary scrolling still works. Drop targets are marked in the DOM:
//   data-drop="cell"   data-lane data-branch data-time   (a time-of-day slot on a track)
//   data-drop="track"  data-lane data-branch              (a track's header: drop people here)
//   data-drop="day"    data-day                           (the previous/next day buttons)
// Every drop target needs data-key, used to highlight it while dragging.

export type DragKind = 'event' | 'person';

export interface DropTarget {
  kind: 'cell' | 'track' | 'day';
  key: string;
  lane?: string;
  branch?: string;
  time?: string;
  day?: number;
  /** position among the cell's cards (cells only) */
  index?: number;
}

export interface DragOptions {
  kind: DragKind;
  id: string;
  /** which drop target kinds this item accepts */
  accepts: DropTarget['kind'][];
  onDrop: (target: DropTarget) => void;
  disabled?: boolean;
}

/** What's being dragged and where it would land; components read this to highlight. */
export const drag = $state<{ active: boolean; kind: DragKind | null; id: string; over: DropTarget | null }>({
  active: false, kind: null, id: '', over: null,
});

const HOLD_MS = 300, MOUSE_SLOP = 5, TOUCH_SLOP = 8;

function targetAt(x: number, y: number, accepts: DropTarget['kind'][], id: string): DropTarget | null {
  for (let el = document.elementFromPoint(x, y) as HTMLElement | null; el; el = el.parentElement) {
    const d = el.dataset, kind = d?.drop as DropTarget['kind'] | undefined;
    if (!kind) continue;
    // a person dropped anywhere on a track's cells goes to that track
    if (kind === 'cell' && !accepts.includes('cell') && accepts.includes('track')) {
      return { kind: 'track', key: 'track:' + (d.lane || '') + ':' + (d.branch || ''), lane: d.lane, branch: d.branch || undefined };
    }
    if (!accepts.includes(kind)) continue;
    const t: DropTarget = { kind, key: d.key || '', lane: d.lane, branch: d.branch || undefined, time: d.time, day: d.day ? +d.day : undefined };
    if (kind === 'cell') {
      const cards = [...el.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c.dataset.id !== id);
      t.index = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length;
    }
    return t;
  }
  return null;
}

/** Svelte action: use:draggable={{ kind, id, accepts, onDrop }} */
export function draggable(node: HTMLElement, opts: DragOptions) {
  let o = opts;
  let startX = 0, startY = 0, pointerId = -1, timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false, ghost: HTMLElement | null = null, offX = 0, offY = 0;

  const blockTouch = (e: TouchEvent) => { if (drag.active) e.preventDefault(); };
  const blockClick = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); };

  function begin(x: number, y: number) {
    pending = false;
    const r = node.getBoundingClientRect();
    offX = x - r.left; offY = y - r.top;
    ghost = node.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', pointerEvents: 'none', zIndex: '1000', opacity: '0.9', transform: 'rotate(1.5deg)', boxShadow: '0 8px 24px rgba(0,0,0,.25)' });
    ghost.classList.add('ghost');
    document.body.appendChild(ghost);
    node.classList.add('dragging');
    Object.assign(drag, { active: true, kind: o.kind, id: o.id, over: null });
    window.addEventListener('touchmove', blockTouch, { passive: false });
    if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* not allowed */ }
    move(x, y);
  }

  function move(x: number, y: number) {
    if (!ghost) return;
    ghost.style.left = x - offX + 'px';
    ghost.style.top = y - offY + 'px';
    drag.over = targetAt(x, y, o.accepts, o.id);
  }

  function end(drop: boolean) {
    clearTimeout(timer);
    pending = false;
    const over = drag.over;
    if (ghost) {
      ghost.remove(); ghost = null;
      node.classList.remove('dragging');
      window.removeEventListener('touchmove', blockTouch);
      // the click that follows a drag shouldn't also open the card
      node.addEventListener('click', blockClick, { capture: true, once: true });
      setTimeout(() => node.removeEventListener('click', blockClick, { capture: true }), 0);
      Object.assign(drag, { active: false, kind: null, id: '', over: null });
      if (drop && over) o.onDrop(over);
    }
    if (pointerId >= 0) { try { node.releasePointerCapture(pointerId); } catch { /* gone */ } }
    pointerId = -1;
  }

  function down(e: PointerEvent) {
    if (o.disabled || e.button > 0) return;
    // controls inside the item keep working; the item itself may be a button
    const control = (e.target as HTMLElement).closest('button, input, textarea, select, a, [contenteditable]');
    if (control && control !== node && node.contains(control)) return;
    startX = e.clientX; startY = e.clientY; pointerId = e.pointerId; pending = true;
    if (e.pointerType !== 'mouse') {
      timer = setTimeout(() => { if (pending) { node.setPointerCapture(pointerId); begin(startX, startY); } }, HOLD_MS);
    }
  }

  function moved(e: PointerEvent) {
    if (e.pointerId !== pointerId) return;
    const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
    if (pending) {
      if (e.pointerType === 'mouse' && dist > MOUSE_SLOP) { node.setPointerCapture(pointerId); begin(e.clientX, e.clientY); }
      else if (e.pointerType !== 'mouse' && dist > TOUCH_SLOP) { clearTimeout(timer); pending = false; pointerId = -1; } // it's a scroll
      return;
    }
    if (ghost) { e.preventDefault(); move(e.clientX, e.clientY); }
  }

  const up = (e: PointerEvent) => { if (e.pointerId === pointerId) end(true); };
  const cancel = (e: PointerEvent) => { if (e.pointerId === pointerId) end(false); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && ghost) end(false); };
  const menu = (e: Event) => { if (pending || ghost) e.preventDefault(); }; // no long-press menu on touch

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', moved);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('contextmenu', menu);
  window.addEventListener('keydown', key);

  return {
    update(next: DragOptions) { o = next; },
    destroy() {
      end(false);
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', moved);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('contextmenu', menu);
      window.removeEventListener('keydown', key);
    },
  };
}
