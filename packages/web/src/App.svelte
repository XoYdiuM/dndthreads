<script lang="ts">
  import { untrack } from 'svelte';
  import { Store } from './lib/store.svelte';
  import { drag } from './lib/drag.svelte';
  import { eventCount } from '@core/v2/index.ts';
  import DayView from './DayView.svelte';
  import Overview from './Overview.svelte';

  let { store = new Store() }: { store?: Store } = $props();

  let fileInput: HTMLInputElement;
  const t = $derived(store.t);
  const dayWord = $derived(t.dayLabel || 'Day');
  const counts = $derived(Array.from({ length: t.dayCount }, (_, i) => t.lanes.reduce((n, l) => n + eventCount(t, l.id, i + 1), 0)));

  function openFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    f.text().then((txt) => store.load(txt));
    (e.target as HTMLInputElement).value = '';
  }

  function saveFile(format: 'v2' | 'v1') {
    const name = (t.title || 'timeline').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + (format === 'v1' ? '-v1' : '') + '.json';
    const url = URL.createObjectURL(new Blob([store.fileText(format)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.say(`Saved ${name}.`);
  }

  function copyFile() {
    navigator.clipboard?.writeText(store.fileText('v2')).then(
      () => store.say('Copied the timeline. Paste it into a .json file to keep it.'),
      () => store.say('Couldn’t copy here. Try Save file.'),
    );
  }

  function onKey(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); store.undo(); }
    else if (!typing && store.view === 'day' && e.key === 'ArrowLeft') store.goTo(store.day - 1);
    else if (!typing && store.view === 'day' && e.key === 'ArrowRight') store.goTo(store.day + 1);
  }

  $effect(() => { document.documentElement.dataset.theme = store.theme; });

  // #day-14 in the address opens day 14 in the panel; the address follows the panel
  function fromHash() {
    const m = /^#day-(\d+)$/.exec(location.hash);
    if (m) { store.setPrefs({ view: 'overview' }); store.peek(+m[1]); }
  }
  $effect(() => {
    untrack(fromHash); // once at start, then only when the address changes
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  });
  $effect(() => {
    const want = store.view === 'overview' && store.panel ? `#day-${store.day}` : '';
    if (location.hash !== want && (want || /^#day-/.test(location.hash))) {
      try { history.replaceState(null, '', want || location.pathname + location.search); } catch { /* sandboxed */ }
    }
  });

  const dayKey = (d: number) => 'day:' + d;
  const isOver = (d: number) => drag.active && drag.over?.key === dayKey(d);
</script>

<svelte:window onkeydown={onKey} />

<div class="shell" class:withpanel={store.view === 'overview' && store.panel}>
<header class="top">
  <div class="title">
    <h1>{t.title}</h1>
    {#if t.subtitle}<p class="sub">{t.subtitle}</p>{/if}
  </div>
  <div class="tools">
    <button class="btn" onclick={() => store.undo()} disabled={!store.canUndo} title="Undo (Ctrl+Z)">Undo</button>
    <button class="btn" onclick={() => fileInput.click()}>Open file…</button>
    <input bind:this={fileInput} type="file" accept=".json,application/json" hidden onchange={openFile} />
    <button class="btn" onclick={() => saveFile('v2')}>Save file</button>
    <button class="btn" onclick={copyFile}>Copy file</button>
    <button class="btn" onclick={() => store.setPrefs({ theme: store.theme === 'dark' ? 'light' : 'dark' })}
      aria-label="Switch to {store.theme === 'dark' ? 'light' : 'dark'} colors">{store.theme === 'dark' ? 'Light' : 'Dark'}</button>
  </div>
</header>

<div class="views" role="tablist" aria-label="View">
  <button role="tab" class="vtab" class:on={store.view === 'overview'} aria-selected={store.view === 'overview'} onclick={() => store.setPrefs({ view: 'overview' })}>All {dayWord.toLowerCase()}s</button>
  <button role="tab" class="vtab" class:on={store.view === 'day'} aria-selected={store.view === 'day'} onclick={() => store.setPrefs({ view: 'day' })}>{dayWord} {store.day}</button>
</div>

{#if store.view === 'day'}
<nav class="days" aria-label="Choose a day">
  <button class="step" class:over={isOver(store.day - 1)} data-drop="day" data-key={dayKey(store.day - 1)} data-day={store.day - 1}
    onclick={() => store.goTo(store.day - 1)} disabled={store.day <= 1} aria-label="Previous {dayWord.toLowerCase()}">‹</button>
  <label class="pick">
    <span class="visually-hidden">{dayWord}</span>
    <select value={store.day} onchange={(e) => store.goTo(+(e.target as HTMLSelectElement).value)}>
      {#each counts as n, i (i)}
        <option value={i + 1}>{dayWord} {i + 1}{n ? ` · ${n} event${n > 1 ? 's' : ''}` : ''}</option>
      {/each}
    </select>
  </label>
  <button class="step" class:over={isOver(store.day + 1)} data-drop="day" data-key={dayKey(store.day + 1)} data-day={store.day + 1}
    onclick={() => store.goTo(store.day + 1)} disabled={store.day >= t.dayCount && !drag.active} aria-label="Next {dayWord.toLowerCase()}">›</button>
  {#if drag.active && drag.kind === 'event'}<span class="hint">Drop on ‹ or › to move it a {dayWord.toLowerCase()}</span>{/if}
</nav>
{/if}

<main>
  {#if store.view === 'day'}
    <DayView {store} />
  {:else}
    <Overview {store} onopen={(d) => store.peek(d)} />
  {/if}
</main>
</div>

{#if store.view === 'overview' && store.panel}
  <aside class="panel" aria-label="{dayWord} {store.day}">
    <div class="phead">
      <button class="step" class:over={isOver(store.day - 1)} data-drop="day" data-key={dayKey(store.day - 1)} data-day={store.day - 1}
        onclick={() => store.goTo(store.day - 1)} disabled={store.day <= 1} aria-label="Previous {dayWord.toLowerCase()}">‹</button>
      <h2>{dayWord} {store.day}</h2>
      <button class="step" class:over={isOver(store.day + 1)} data-drop="day" data-key={dayKey(store.day + 1)} data-day={store.day + 1}
        onclick={() => store.goTo(store.day + 1)} disabled={store.day >= t.dayCount && !drag.active} aria-label="Next {dayWord.toLowerCase()}">›</button>
      <span class="grow"></span>
      <button class="btn small quiet" onclick={() => store.openDay(store.day)}>Full view</button>
      <button class="btn small quiet close" onclick={() => (store.panel = false)} aria-label="Close">×</button>
    </div>
    <div class="pbody"><DayView {store} compact /></div>
  </aside>
{/if}

{#if store.toast}<div class="toast" role="status">{store.toast}</div>{/if}
