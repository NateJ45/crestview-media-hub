<script lang="ts">
	// The rota's state, once, in the shell (the top rail) instead of in every leader page header.
	// Words always; the dot is extra. Drawn for the navy chrome, or `onLight` on the page surface
	// (the rail from 1024px). Two true things (flow audit 2026-12-11; the Sheet sync is gone): when
	// the rota last changed, and whether this screen gets changes as they happen (the realtime
	// link). Never "Live": red Live means a service on air (StatusLamp).
	import { page } from '$app/state';
	import { adminLive } from '#lib/live-context.js';
	import type { LiveStatus } from '#lib/live.svelte.js';
	import { changedWords, syncWords } from '#lib/sync-words.js';

	let { compact = false, onLight = false }: { compact?: boolean; onLight?: boolean } = $props();

	const live = adminLive();
	const status = $derived<LiveStatus>(live?.status ?? 'idle');
	// The (admin) layout load carries the last change, judged at the moment it loaded.
	const changedAt = $derived(String(page.data.syncedAt ?? ''));
	const loadedAt = $derived(Number(page.data.loadedAt ?? 0));
	const word = $derived(
		status === 'offline'
			? 'Offline, trying again'
			: status === 'live'
				? changedWords(changedAt, loadedAt)
				: 'Connecting'
	);
	const detail = $derived(
		status === 'offline'
			? 'This screen is not getting changes as they happen. It catches up when it reconnects.'
			: `${changedAt ? `${syncWords({ checkedAt: '', changedAt }, loadedAt)} ` : ''}Changes anyone makes show here at once.`
	);
</script>

<div
	role="status"
	class="sync"
	data-tour="sync-state"
	class:compact
	class:light={onLight}
	data-state={status}
	title={detail}
>
	<span class="dot" aria-hidden="true"></span>
	<span class="text">
		<span class="word">{word}</span>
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
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--side-ink);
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
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink2);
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
