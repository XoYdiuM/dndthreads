<script lang="ts">
  // One event: a compact card you can drag; tap it to open and edit in place.
  import { moveEvent, removeEvent, branchesOn, TIMES, TIME_LABELS, type TimelineEvent, type Lane, type Track } from '@core/v2/index.ts';
  import { STATUS } from '@core/index.js';
  import type { Store } from './lib/store.svelte';
  import { draggable, type DropTarget } from './lib/drag.svelte';

  let { store, event: e, columns, onDrop }: {
    store: Store; event: TimelineEvent; columns: { lane: Lane; track: Track; key: string }[]; onDrop: (t: DropTarget) => void;
  } = $props();

  let open = $state(false);
  let moving = $state(false);
  let move = $state({ day: 0, track: '', time: '' });

  const statuses = Object.entries(STATUS as Record<string, { label: string }>);
  const set = (field: 'title' | 'where' | 'summary' | 'status' | 'notes', value: string) =>
    store.edit((t) => { const x = t.events.find((y) => y.id === e.id); if (!x) return false; (x as any)[field] = field === 'title' ? value.trim() || 'Untitled' : value; });

  /** Beats edit as one per line; unchanged lines keep their people, place and time. */
  function setBeats(text: string) {
    store.edit((t) => {
      const x = t.events.find((y) => y.id === e.id); if (!x) return false;
      const old = new Map(x.beats.map((b) => [b.text, b]));
      x.beats = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => old.get(l) ?? { text: l });
    });
  }

  function startMove() {
    move = { day: e.day, track: e.lane + ':' + (e.branch || ''), time: e.time || '' };
    moving = true;
  }
  const trackOptions = $derived.by(() => {
    const day = move.day || e.day;
    return store.t.lanes.flatMap((l) => [
      { key: l.id + ':', label: l.name },
      ...branchesOn(store.t, l.id, day).map((b) => ({ key: l.id + ':' + b.id, label: `${l.name}: ${b.name}` })),
    ]);
  });
  function doMove() {
    const [lane, branch] = move.track.split(':');
    const day = +move.day;
    if (store.edit((t) => moveEvent(t, e.id, { lane, branch: branch || null, day, time: (move.time || null) as any }))) {
      moving = false;
      if (day !== store.day) { store.goTo(day); store.say(`Moved to ${store.t.dayLabel} ${day}.`); }
    }
  }
  function del() {
    store.edit((t) => removeEvent(t, e.id), `Deleted “${e.title}”. Undo brings it back.`);
  }
  function toggle(ev: Event) {
    if ((ev.target as HTMLElement).closest('.body')) return;
    open = !open;
  }
</script>

<div class="card" class:open data-card data-id={e.id} style="--lane:{store.t.lanes.find((l) => l.id === e.lane)?.color}"
  use:draggable={{ kind: 'event', id: e.id, accepts: ['cell', 'day'], onDrop, disabled: open }}>
  <div class="face" role="button" tabindex="0" aria-expanded={open} onclick={toggle} onkeydown={(k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); open = !open; } }}>
    <span class="ttl">{e.title}</span>
    {#if e.where}<span class="where">{e.where}</span>{/if}
    <span class="meta">
      {#if e.status !== 'confirmed'}<span class="status s-{e.status}">{(STATUS as any)[e.status].label}</span>{/if}
      {#if e.beats.length}<span>{e.beats.length} beat{e.beats.length > 1 ? 's' : ''}</span>{/if}
      {#if e.quotes.length}<span>{e.quotes.length} quote{e.quotes.length > 1 ? 's' : ''}</span>{/if}
    </span>
  </div>

  {#if open}
    <div class="body">
      <label>Title <input value={e.title} onchange={(x) => set('title', x.currentTarget.value)} /></label>
      <label>Where <input value={e.where} onchange={(x) => set('where', x.currentTarget.value)} /></label>
      <label>What happened <textarea rows="3" value={e.summary} onchange={(x) => set('summary', x.currentTarget.value)}></textarea></label>
      <label>Beats, one per line <textarea rows={Math.max(3, Math.min(12, e.beats.length + 1))} value={e.beats.map((b) => b.text).join('\n')} onchange={(x) => setBeats(x.currentTarget.value)}></textarea></label>
      {#if e.quotes.length}
        <div class="quotes">{#each e.quotes as q, i (i)}<blockquote>“{q.text}”{#if q.who} <cite>{q.who}</cite>{/if}</blockquote>{/each}</div>
      {/if}
      <label>Status
        <select value={e.status} onchange={(x) => set('status', x.currentTarget.value)}>
          {#each statuses as [k, s] (k)}<option value={k}>{s.label}</option>{/each}
        </select>
      </label>

      {#if moving}
        <div class="move">
          <label>{store.t.dayLabel} <input type="number" min="1" bind:value={move.day} /></label>
          <label>Party or group
            <select bind:value={move.track}>{#each trackOptions as o (o.key)}<option value={o.key}>{o.label}</option>{/each}</select>
          </label>
          <label>Time of day
            <select bind:value={move.time}>
              <option value="">During the day</option>
              {#each TIMES as tm (tm)}<option value={tm}>{TIME_LABELS[tm]}</option>{/each}
            </select>
          </label>
          <div class="acts"><button class="btn quiet" onclick={() => (moving = false)}>Cancel</button><button class="btn" onclick={doMove}>Move</button></div>
        </div>
      {/if}
      <div class="acts">
        {#if !moving}<button class="btn quiet" onclick={startMove}>Move to…</button>{/if}
        <button class="btn quiet danger" onclick={del}>Delete</button>
        <button class="btn" onclick={() => (open = false)}>Done</button>
      </div>
    </div>
  {/if}
</div>
