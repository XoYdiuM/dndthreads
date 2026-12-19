<script lang="ts">
  // Split a party into groups from the current day: name the groups, choose how long
  // they're apart, and put each person in a group (or leave them with the party).
  import { untrack } from 'svelte';
  import { membersOnTrack, splitLane, assignToBranch } from '@core/v2/index.ts';
  import type { Store } from './lib/store.svelte';

  let { store, laneId, onclose }: { store: Store; laneId: string; onclose: () => void } = $props();

  const lane = $derived(store.t.lanes.find((l) => l.id === laneId)!);
  const day = untrack(() => store.day); // the day the dialog opened on
  const members = $derived(membersOnTrack(store.t, laneId, day));
  let names = $state(['', '']);
  let until = $state<'day' | 'open'>('day');
  let pick = $state<Record<string, number>>({});

  let dlg: HTMLDialogElement;
  $effect(() => { dlg?.showModal?.(); });

  function go() {
    const groups = names.map((n, i) => n.trim() || `Group ${i + 1}`);
    const ok = store.edit((t) => {
      const made = splitLane(t, laneId, day, groups, until === 'day' ? day : null);
      if (!made.length) return false;
      for (const [charId, i] of Object.entries(pick)) {
        if (i < 0) continue;
        const r = assignToBranch(t, charId, laneId, made[i].id, day);
        if (!r.ok) return r;
      }
    }, `${lane.name} split into ${groups.join(' and ')}. Drag events and people between them.`);
    if (ok) close();
  }
  function close() { dlg?.close?.(); onclose(); }
</script>

<dialog bind:this={dlg} class="dialog" onclose={onclose} aria-labelledby="split-title">
  <h2 id="split-title">Split up {lane.name} on {store.t.dayLabel.toLowerCase()} {day}</h2>
  <div class="form">
    {#each names as _, i (i)}
      <label>Group {i + 1} <input bind:value={names[i]} placeholder="Group {i + 1}" /></label>
    {/each}
    <button class="btn small quiet" onclick={() => (names = [...names, ''])}>Add another group</button>

    <fieldset>
      <legend>How long are they apart?</legend>
      <label class="row"><input type="radio" bind:group={until} value="day" /> Just this {store.t.dayLabel.toLowerCase()}</label>
      <label class="row"><input type="radio" bind:group={until} value="open" /> Until they rejoin (choose Rejoin later)</label>
    </fieldset>

    {#if members.length}
      <fieldset>
        <legend>Who goes where?</legend>
        {#each members as m (m.c.id)}
          <label class="row">{m.c.name}
            <select value={pick[m.c.id] ?? -1} onchange={(e) => (pick[m.c.id] = +e.currentTarget.value)}>
              <option value={-1}>Stays with {lane.name}</option>
              {#each names as n, i (i)}<option value={i}>{n.trim() || `Group ${i + 1}`}</option>{/each}
            </select>
          </label>
        {/each}
      </fieldset>
    {/if}
  </div>
  <div class="acts">
    <button class="btn quiet" onclick={close}>Cancel</button>
    <button class="btn" onclick={go}>Split up</button>
  </div>
</dialog>
