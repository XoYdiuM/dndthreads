<script lang="ts">
  // The long view: every lane across every day. Busy days show their first few events
  // and a count; choosing a day opens it in the day view. Drag events between days and lanes.
  import { addEvent, emptyDays, byPosition, TIME_LABELS, type TimelineEvent } from '@core/v2/index.ts';
  import type { Store } from './lib/store.svelte';
  import { drag, draggable, type DropTarget } from './lib/drag.svelte';

  let { store, onopen }: { store: Store; onopen: (day: number) => void } = $props();

  const SHOW = 3;
  const t = $derived(store.t);
  const days = $derived(Array.from({ length: t.dayCount }, (_, i) => i + 1));
  const branchName = (id?: string) => (id ? t.branches.find((b) => b.id === id)?.name : undefined);
  const branchRank = (id?: string) => (id ? 1 + t.branches.findIndex((b) => b.id === id) : 0);

  /** lane id -> day -> events, in reading order */
  const byCell = $derived.by(() => {
    const m = new Map<string, Map<number, TimelineEvent[]>>();
    for (const l of t.lanes) m.set(l.id, new Map());
    for (const e of t.events) {
      const row = m.get(e.lane)!;
      if (!row.has(e.day)) row.set(e.day, []);
      row.get(e.day)!.push(e);
    }
    for (const row of m.values()) for (const list of row.values()) list.sort((a, b) => branchRank(a.branch) - branchRank(b.branch) || byPosition(a, b));
    return m;
  });
  const gaps = $derived(new Map(t.lanes.map((l) => [l.id, new Set(emptyDays(t, l.id))])));
  const dayTotals = $derived(days.map((d) => t.lanes.reduce((n, l) => n + (byCell.get(l.id)?.get(d)?.length || 0), 0)));

  let adding = $state<{ key: string; title: string } | null>(null);
  const key = (lane: string, day: number) => `ov:${lane}:${day}`;
  const over = (k: string) => drag.active && drag.over?.key === k;

  const drop = (id: string, target: DropTarget) => store.dropEvent(id, target);
  function finishAdd(lane: string, day: number) {
    const title = adding?.title.trim();
    adding = null;
    if (title) store.edit((tl) => addEvent(tl, { lane, day, title }));
  }

  let scroller: HTMLElement;
  $effect(() => {
    // bring the selected day into view when the overview opens
    const el = scroller?.querySelector<HTMLElement>(`[data-dayhead="${store.day}"]`);
    el?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  });
  const autofocus = (n: HTMLElement) => n.focus();

  /**
   * Desktop scrolling as easy as a phone swipe: the mouse wheel scrolls sideways (the page
   * takes over at either end), and dragging an empty spot pans. Touch keeps native scrolling.
   */
  function pan(node: HTMLElement) {
    let startX = 0, startLeft = 0, id = -1, moved = false;
    const wheel = (e: WheelEvent) => {
      if (e.shiftKey || e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const max = node.scrollWidth - node.clientWidth;
      const next = Math.max(0, Math.min(max, node.scrollLeft + e.deltaY));
      if (next === node.scrollLeft) return;
      e.preventDefault();
      node.scrollLeft = next;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, input, form, [data-card]')) return;
      startX = e.clientX; startLeft = node.scrollLeft; id = e.pointerId; moved = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < 4) return;
      if (!moved) { moved = true; node.classList.add('panning'); try { node.setPointerCapture(id); } catch { /* fine */ } }
      node.scrollLeft = startLeft - dx;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1; node.classList.remove('panning');
      try { node.releasePointerCapture(e.pointerId); } catch { /* fine */ }
    };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    return { destroy() {
      node.removeEventListener('wheel', wheel);
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
    } };
  }

  /** ← and → step a day at a time (with the panel open, they change its day). */
  function keys(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
    if (e.key === 'Escape' && store.panel) { store.panel = false; return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (store.panel) { store.goTo(store.day + (e.key === 'ArrowLeft' ? -1 : 1)); e.preventDefault(); return; }
    const col = scroller.querySelector<HTMLElement>('.dayhead')?.offsetWidth || 136;
    scroller.scrollBy?.({ left: e.key === 'ArrowLeft' ? -col : col, behavior: 'smooth' });
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={keys} />

<div class="ov" bind:this={scroller} use:pan style="--days:{t.dayCount}">
  <div class="ovgrid">
    <div class="ovcorner">{t.dayLabel}</div>
    {#each days as d (d)}
      <button class="dayhead" class:sel={d === store.day} aria-pressed={store.panel && d === store.day} data-dayhead={d} onclick={() => onopen(d)} title={t.dayNotes[d] || `Open ${t.dayLabel.toLowerCase()} ${d}`}>
        <span class="dn">{d}</span>
        {#if dayTotals[d - 1]}<span class="dc">{dayTotals[d - 1]}</span>{/if}
        {#if t.dayNotes[d]}<span class="note" aria-label="Has a day note">✎</span>{/if}
      </button>
    {/each}

    {#each t.lanes as l (l.id)}
      <div class="lanehead" style="--lane:{l.color}">{l.name}</div>
      {#each days as d (d)}
        {@const evs = byCell.get(l.id)?.get(d) || []}
        {@const k = key(l.id, d)}
        <div class="ovcell" class:selcol={store.panel && d === store.day} class:over={over(k)} class:gap={gaps.get(l.id)?.has(d)} class:now={l.now === d} class:packed={evs.length > SHOW}
          style="--lane:{l.color}" data-drop="cell" data-key={k} data-lane={l.id} data-day={d}>
          {#each evs.slice(0, SHOW) as e (e.id)}
            <button class="chip-ev" data-card data-id={e.id} onclick={() => onopen(d)}
              use:draggable={{ kind: 'event', id: e.id, accepts: ['cell', 'day'], onDrop: (tg) => drop(e.id, tg) }}>
              {#if branchName(e.branch) || e.time}<span class="tag">{[branchName(e.branch), e.time ? TIME_LABELS[e.time] : ''].filter(Boolean).join(' · ')}</span>{/if}
              <span class="et">{e.title}</span>
            </button>
          {/each}
          {#if evs.length > SHOW}
            <button class="more" onclick={() => onopen(d)}>+{evs.length - SHOW} more</button>
          {/if}
          {#if adding?.key === k}
            <form onsubmit={(ev) => { ev.preventDefault(); finishAdd(l.id, d); }}>
              <input class="ovadd" use:autofocus bind:value={adding.title} placeholder="What happened?" aria-label="New event title"
                onblur={() => finishAdd(l.id, d)} onkeydown={(ev) => { if (ev.key === 'Escape') adding = null; }} />
            </form>
          {:else}
            <button class="add" aria-label="Add an event: {l.name}, {t.dayLabel} {d}" onclick={() => (adding = { key: k, title: '' })}>+</button>
          {/if}
          {#if l.now === d}<span class="nowtag">now</span>{/if}
        </div>
      {/each}
    {/each}
  </div>
</div>
<p class="ovhelp">Scroll sideways with the mouse wheel, by dragging an empty spot, or with ← →. Choose a {t.dayLabel.toLowerCase()} to open it. Drag an event to another {t.dayLabel.toLowerCase()} or party{#if gaps.size}; shaded cells are {t.dayLabel.toLowerCase()}s a party has nothing for yet{/if}.</p>
