<script lang="ts">
	// The wall clock at the foot of the wide sidebar (DESIGN.md "Sidebar foot"): church time in
	// Cincinnati (EST or EDT, from the time zone database), 12-hour with seconds, so everyone in the
	// booth works to one clock. It corrects a wrong device clock once from the server's Date header
	// (`serverOffset`). Drawn only in the browser: the server's second would be stale by the time
	// the page shows, so the space is held and filled on mount (no layout shift). Ticks on the
	// second boundary; nothing pulses or animates.
	import { onMount } from 'svelte';
	import { churchTime, serverOffset } from '#lib/church-clock.js';

	let offset = 0;
	let now = $state<Date | null>(null);
	const t = $derived(now ? churchTime(now) : null);

	onMount(() => {
		let timer: ReturnType<typeof setTimeout>;
		const tick = () => {
			const ms = Date.now() + offset;
			now = new Date(ms);
			timer = setTimeout(tick, 1000 - (ms % 1000) + 5);
		};
		tick();
		const sent = Date.now();
		fetch('/robots.txt', { method: 'HEAD', cache: 'no-store' })
			.then((r) => {
				offset = serverOffset(r.headers.get('date'), sent, Date.now());
				if (offset) {
					clearTimeout(timer);
					tick();
				}
			})
			.catch(() => {});
		return () => clearTimeout(timer);
	});
</script>

<div class="clock">
	<p class="label">
		Church time{#if t}<span class="zone">{t.zone}</span>{/if}
	</p>
	<p class="face" aria-hidden={t ? undefined : 'true'}>
		{#if t}
			<time datetime={now?.toISOString()} aria-label={t.spoken}>
				<span class="hm">{t.hm}</span><span class="s">:{t.s}</span>
				<span class="ampm">{t.ampm}</span><span class="zone-inline">{t.zone}</span>
			</time>
		{:else}
			<span class="hm">&nbsp;</span>
		{/if}
	</p>
	<p class="day">{t?.day ?? ' '}</p>
</div>

<style>
	/* A readout, not a control: no fill, no hover. Tabular figures keep it from jittering. */
	.clock {
		display: grid;
		row-gap: var(--s-h);
		padding: 0 var(--s-3);
		color: var(--side-ink);
	}
	p {
		margin: 0;
	}
	.label {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		white-space: nowrap;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--side-label);
	}
	.zone {
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--side-hover);
		color: var(--side-ink);
		font-weight: var(--w-bold);
		line-height: 18px; /* raw-ok: line box equals the 18px zone pill height */
	}
	.face {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-tight);
		white-space: nowrap;
	}
	.hm {
		color: var(--side-ink-strong);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
	}
	.s {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--side-ink);
	}
	.ampm {
		margin-left: var(--s-h);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--side-ink);
	}
	.day {
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	/* Short windows: one line, the time and its zone, so the links above never scroll. */
	.zone-inline {
		display: none;
	}
	@media (max-height: 860px) {
		.label,
		.day {
			display: none;
		}
		.hm {
			font-size: var(--t-lg);
		}
		.zone-inline {
			display: inline;
			margin-left: var(--s-2);
			font-size: var(--t-xs);
			font-weight: var(--w-bold);
			color: var(--side-label);
		}
	}
</style>
