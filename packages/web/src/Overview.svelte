<script lang="ts">
  // The long view: every lane across every day. Busy days show their first few events
  // and a count; choosing a day opens it in the day view. Drag events between days and lanes.
  import { addEvent, moveEvent, emptyDays, byPosition, TIME_LABELS, type TimelineEvent } from '@core/v2/index.ts';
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

  function drop(id: string, target: DropTarget) {
    if (target.kind !== 'cell' || !target.lane || !target.day) return;
    const e = t.events.find((x) => x.id === id);
    if (!e || (e.lane === target.lane && e.day === target.day)) return;
    store.edit((tl) => moveEvent(tl, id, { lane: target.lane, day: target.day }), `Moved “${e.title}” to ${t.dayLabel} ${target.day}.`);
  }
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
</script>

<div class="ov" bind:this={scroller} style="--days:{t.dayCount}">
  <div class="ovgrid">
    <div class="ovcorner">{t.dayLabel}</div>
    {#each days as d (d)}
      <button class="dayhead" class:sel={d === store.day} data-dayhead={d} onclick={() => onopen(d)} title={t.dayNotes[d] || `Open ${t.dayLabel.toLowerCase()} ${d}`}>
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
        <div class="ovcell" class:over={over(k)} class:gap={gaps.get(l.id)?.has(d)} class:now={l.now === d} class:packed={evs.length > SHOW}
          style="--lane:{l.color}" data-drop="cell" data-key={k} data-lane={l.id} data-day={d}>
          {#each evs.slice(0, SHOW) as e (e.id)}
            <button class="chip-ev" data-card data-id={e.id} onclick={() => onopen(d)}
              use:draggable={{ kind: 'event', id: e.id, accepts: ['cell'], onDrop: (tg) => drop(e.id, tg) }}>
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
<p class="ovhelp">Choose a {t.dayLabel.toLowerCase()} to open it. Drag an event to another {t.dayLabel.toLowerCase()} or party{#if gaps.size}; shaded cells are {t.dayLabel.toLowerCase()}s a party has nothing for yet{/if}.</p>
