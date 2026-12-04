<script lang="ts">
	// The rota sync state, once, in the shell (the top rail) instead of in every coordinator page
	// header. Words always; the dot is extra. Drawn for the navy chrome, or `onLight` on the page
	// surface (the rail from 1024px).
	// "Up to date", not "Live": red Live means a service on air (StatusLamp). This is the
	// connection to the Sheet's copy.
	import { page } from '$app/state';
	import { adminLive } from '#lib/live-context.js';
	import type { LiveStatus } from '#lib/live.svelte.js';
	import { syncCheck, syncWords } from '#lib/sync-words.js';

	let { compact = false, onLight = false }: { compact?: boolean; onLight?: boolean } = $props();

	const live = adminLive();
	const status = $derived<LiveStatus>(live?.status ?? 'idle');
	const words: Record<LiveStatus, string> = {
		idle: 'Connecting',
		connecting: 'Connecting',
		live: 'Up to date',
		offline: 'Offline, trying again'
	};
	// The (admin) layout load carries both times, judged at the moment it loaded.
	const times = $derived({
		checkedAt: String(page.data.checkedAt ?? ''),
		changedAt: String(page.data.syncedAt ?? '')
	});
	const loadedAt = $derived(Number(page.data.loadedAt ?? 0));
	const stale = $derived(status === 'live' && syncCheck(times, loadedAt) === 'stale');
	const word = $derived(stale ? 'Not checked lately' : words[status]);
	const detail = $derived(times.changedAt ? syncWords(times, loadedAt) : '');
</script>

<div
	role="status"
	class="sync"
	data-tour="sync-state"
	class:compact
	class:light={onLight}
	data-state={stale ? 'offline' : status}
	title={detail || 'Changes in the Sheet show up here at once'}
>
	<span class="dot" aria-hidden="true"></span>
	<span class="text">
		<span class="word">{word}</span>
		{#if detail && !compact}<span class="when">{detail}</span>{/if}
	</span>
</div>

<style>
	.sync {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		color: var(--side-ink);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		min-width: 0;
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.word {
		font-weight: var(--w-semi);
		color: var(--side-ink-strong);
	}
	.when {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		margin-top: 0.4em;
		border-radius: var(--r-pill);
		background: var(--side-mark);
	}
	/* Connecting: a ring, not a fill. Offline: the warm amber the dark theme already uses. */
	.sync[data-state='idle'] .dot,
	.sync[data-state='connecting'] .dot {
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--side-ink); /* raw-ok: ring in the --side-ink colour */
	}
	.sync[data-state='offline'] .dot {
		background: var(--warn);
	}
	.light {
		color: var(--ink2);
	}
	.light .word {
		color: var(--ink);
	}
	.light .dot {
		background: var(--sky);
	}
	.light[data-state='idle'] .dot,
	.light[data-state='connecting'] .dot {
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--ink2); /* raw-ok: ring in the --ink2 colour */
	}
	.light[data-state='offline'] .dot {
		background: var(--warn);
	}
	.compact {
		align-items: center;
	}
	.compact .dot {
		margin-top: 0;
	}
	.compact .word {
		font-weight: var(--w-semi);
	}
</style>
