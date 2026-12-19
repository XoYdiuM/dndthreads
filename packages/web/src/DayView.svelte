<script lang="ts">
  // One day across every lane: a column per track (a lane, or a group split off from it),
  // a row per time of day. On narrow screens, one track at a time with tabs.
  // compact: every track stacked in one column (the side panel and phone sheet); empty
  // times fold into a row of small "add" buttons and reappear while something is dragged.
  import { dayView, membersOnTrack, ROWS, ROW_LABELS, lint, addEvent, endBranch, removeBranch, assignToBranch, type Row, type Track, type TimelineV2 } from '@core/v2/index.ts';
  import { moveChar } from '@core/index.js';
  import type { Store } from './lib/store.svelte';
  import { drag, draggable, type DropTarget } from './lib/drag.svelte';
  import EventCard from './EventCard.svelte';
  import SplitDialog from './SplitDialog.svelte';

  let { store, compact = false }: { store: Store; compact?: boolean } = $props();

  const view = $derived(dayView(store.t, store.day));
  const columns = $derived(view.lanes.flatMap((dl) => dl.tracks.map((track) => ({ lane: dl.lane, track, key: dl.lane.id + ':' + (track.branch?.id || '') }))));
  const issues = $derived(lint(store.t).filter((i) => store.t.events.find((e) => e.id === i.event)?.day === store.day));

  let narrow = $state(false);
  let tab = $state('');
  let adding = $state<{ key: string; title: string } | null>(null);
  let splitting = $state<string | null>(null);

  $effect(() => {
    const mq = window.matchMedia?.('(max-width: 760px)');
    if (!mq) return;
    narrow = mq.matches;
    const on = () => { narrow = mq.matches; };
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  });

  const shown = $derived(narrow ? columns.filter((c) => c.key === (columns.some((x) => x.key === tab) ? tab : columns[0]?.key)) : columns);
  const cellKey = (colKey: string, row: Row) => 'cell:' + colKey + ':' + row;
  const trackKey = (colKey: string) => 'track:' + colKey;
  const over = (key: string) => drag.active && drag.over?.key === key;
  const people = (lane: string, branch?: string) => membersOnTrack(store.t, lane, store.day, branch);

  const dropEvent = (id: string, target: DropTarget) => store.dropEvent(id, target);

  /** Move a person to a track: another lane, a group, or back to the main track. */
  function dropPerson(charId: string, lane: string, branch?: string) {
    const day = store.day;
    store.edit((t: TimelineV2) => {
      const c = t.characters.find((x) => x.id === charId);
      if (!c) return { ok: false, reason: 'No such character.' };
      const covers = (x: { from: number; to: number | null }) => x.from <= day && (x.to == null || x.to >= day);
      const m = c.memberships.find((x) => x.lane === lane && covers(x)) || c.memberships.find(covers);
      if (!m) return { ok: false, reason: `${c.name} isn’t with anyone on this day.` };
      if (m.lane !== lane) {
        if (m.branch) { const r = assignToBranch(t, c.id, m.lane, null, day); if (!r.ok) return r; }
        const cur = c.memberships.find((x) => x.lane === m.lane && !x.branch && x.from <= day && (x.to == null || x.to >= day));
        if (!cur || !moveChar(c, cur, day, lane)) return { ok: false, reason: `${c.name} can’t move there on this day.` };
      }
      return assignToBranch(t, c.id, lane, branch ?? null, day);
    });
  }

  function startAdd(key: string) { adding = { key, title: '' }; }
  function finishAdd(lane: string, branch: string | undefined, row: Row) {
    const title = adding?.title.trim();
    adding = null;
    if (!title) return;
    store.edit((t) => addEvent(t, { lane, day: store.day, branch, time: row === 'anytime' ? undefined : row, title }));
  }

  function rejoin(track: Track) {
    const b = track.branch!;
    if (b.from >= store.day) store.edit((t) => removeBranch(t, b.id), `${b.name} rejoined. Its events and people are back with the party.`);
    else store.edit((t) => endBranch(t, b.id, store.day - 1), `${b.name} rejoins from this ${store.t.dayLabel.toLowerCase()} on.`);
  }

  function rowEmpty(row: Row) { return shown.every((c) => !c.track.rows[row].length); }
  /** compact: times to show for a track (busy ones, the one being added to, or all while dragging) */
  const showRow = (key: string, rows: Record<Row, unknown[]>, row: Row) =>
    rows[row].length > 0 || adding?.key === cellKey(key, row) || (drag.active && drag.kind === 'event');
  const autofocus = (n: HTMLElement) => n.focus();
  type Column = (typeof columns)[number];
</script>

{#if view.note}<p class="daynote">{view.note}</p>{/if}

{#snippet trackHead(c: Column)}
  {@const ppl = people(c.lane.id, c.track.branch?.id)}
  <div class="head" class:over={over(trackKey(c.key))} style="--lane:{c.lane.color}"
    data-drop="track" data-key={trackKey(c.key)} data-lane={c.lane.id} data-branch={c.track.branch?.id || ''}>
    <div class="lane">{c.lane.name}</div>
    {#if c.track.branch}<div class="group">{c.track.name}</div>{/if}
    {#if c.lane.roster}
      <ul class="people" aria-label="With {c.track.name}">
        {#each ppl as p (p.c.id)}
          <li class="chip" use:draggable={{ kind: 'person', id: p.c.id, accepts: ['track'], onDrop: (tg) => tg.lane && dropPerson(p.c.id, tg.lane, tg.branch) }}>
            <span>{p.c.name}</span>
            <select class="chipmenu" aria-label="Move {p.c.name}" value="" onchange={(e) => { const v = (e.target as HTMLSelectElement).value; (e.target as HTMLSelectElement).value = ''; if (v) { const [l, b] = v.split(':'); dropPerson(p.c.id, l, b || undefined); } }}>
              <option value="" disabled>Move {p.c.name} to…</option>
              {#each columns.filter((x) => x.key !== c.key) as x (x.key)}
                <option value={x.key}>{x.track.branch ? `${x.lane.name}: ${x.track.name}` : x.lane.name}</option>
              {/each}
            </select>
          </li>
        {:else}
          <li class="none">Nobody listed</li>
        {/each}
      </ul>
    {/if}
    <div class="headacts">
      {#if c.track.branch}
        <button class="btn small quiet" onclick={() => rejoin(c.track)}>Rejoin</button>
      {:else if c.lane.roster}
        <button class="btn small quiet" onclick={() => (splitting = c.lane.id)}>Split up…</button>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet slot(c: Column, row: Row)}
  {@const key = cellKey(c.key, row)}
  {@const evs = c.track.rows[row]}
  <div class="cell" class:over={over(key)} class:empty={!evs.length} style="--lane:{c.lane.color}"
    data-drop="cell" data-key={key} data-lane={c.lane.id} data-branch={c.track.branch?.id || ''} data-time={row}>
    {#each evs as e, i (e.id)}
      {#if over(key) && drag.over?.index === i && drag.id !== e.id}<div class="insert"></div>{/if}
      <EventCard {store} event={e} {columns} onDrop={(tg) => dropEvent(e.id, tg)} />
    {/each}
    {#if over(key) && (drag.over?.index ?? 0) >= evs.filter((x) => x.id !== drag.id).length}<div class="insert"></div>{/if}
    {#if adding?.key === key}
      <form class="quickadd" onsubmit={(ev) => { ev.preventDefault(); finishAdd(c.lane.id, c.track.branch?.id, row); }}>
        <input use:autofocus bind:value={adding.title} placeholder="What happened?" aria-label="New event title"
          onblur={() => finishAdd(c.lane.id, c.track.branch?.id, row)} onkeydown={(ev) => { if (ev.key === 'Escape') adding = null; }} />
      </form>
    {:else}
      <button class="add" onclick={() => startAdd(key)} aria-label="Add an event: {c.track.name}, {ROW_LABELS[row]}">+</button>
    {/if}
  </div>
{/snippet}

{#if compact}
  <div class="stack">
    {#each columns as c (c.key)}
      <section class="track" style="--lane:{c.lane.color}">
        {@render trackHead(c)}
        {#each ROWS as row (row)}
          {#if showRow(c.key, c.track.rows, row)}
            <div class="srow"><div class="rowlabel">{ROW_LABELS[row]}</div>{@render slot(c, row)}</div>
          {/if}
        {/each}
        {#if ROWS.some((r) => !showRow(c.key, c.track.rows, r))}
          <div class="addtimes" aria-label="Add an event to {c.track.name}">
            <span>Add:</span>
            {#each ROWS.filter((r) => !showRow(c.key, c.track.rows, r)) as r (r)}
              <button class="btn small quiet" onclick={() => startAdd(cellKey(c.key, r))} aria-label="Add an event: {c.track.name}, {ROW_LABELS[r]}">{r === 'anytime' ? 'During the day' : ROW_LABELS[r]}</button>
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>
{:else}
{#if narrow && columns.length > 1}
    <div class="tabs" role="tablist">
      {#each columns as c (c.key)}
        <button role="tab" aria-selected={shown[0]?.key === c.key} class="tab" class:on={shown[0]?.key === c.key} class:over={over(trackKey(c.key))}
          style="--lane:{c.lane.color}" data-drop="track" data-key={trackKey(c.key)} data-lane={c.lane.id} data-branch={c.track.branch?.id || ''}
          onclick={() => (tab = c.key)}>
          {c.track.branch ? c.track.name : c.lane.name}{#if c.track.count}<span class="n">{c.track.count}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="grid" class:narrow style="--cols:{shown.length}">
    <div class="corner"></div>
    {#each shown as c (c.key)}{@render trackHead(c)}{/each}
    {#each ROWS as row (row)}
      <div class="rowlabel" class:empty={rowEmpty(row)}>{ROW_LABELS[row]}</div>
      {#each shown as c (c.key)}{@render slot(c, row)}{/each}
    {/each}
  </div>
{/if}

{#if issues.length}
  <section class="checks">
    <h2>Checks for this {store.t.dayLabel.toLowerCase()}</h2>
    <ul>{#each issues as i (i.event + i.message)}<li>{i.message}</li>{/each}</ul>
  </section>
{/if}

{#if splitting}
  <SplitDialog {store} laneId={splitting} onclose={() => (splitting = null)} />
{/if}
