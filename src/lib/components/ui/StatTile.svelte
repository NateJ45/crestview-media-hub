<script lang="ts">
	// A number with its label, for dashboard rows (put four in `.grid-stats`).
	// `tone` follows the KpiStrip dot rule (`kpiDot`): only `warn` and `bad` draw an amber
	// "worth a look" dot; the label carries the meaning, never the colour.
	import { countUp } from '#lib/motion.js';
	import { kpiDot, type KpiTone } from './kpi-dot.js';
	type Tone = KpiTone;

	let {
		label,
		value,
		hint,
		tone = 'neutral',
		href,
		pending = false
	}: {
		label: string;
		value: string | number;
		hint?: string;
		tone?: Tone;
		href?: string;
		/** Not available yet (nothing has happened): a dash that says so, never a bare 0. */
		pending?: boolean;
	} = $props();

	const dot = $derived(kpiDot(tone));
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="tile" class:link={!!href}>
	<span class="label">
		{#if dot}<span class="dot" style:background={dot} aria-hidden="true"></span>{/if}
		{label}
	</span>
	{#if pending}
		<span class="value readout pending" role="img" aria-label="Not available yet">&ndash;</span>
	{:else}
		<span class="value readout" use:countUp>{value}</span>
	{/if}
	{#if hint}<span class="hint">{hint}</span>{/if}
</svelte:element>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		height: 100%;
		min-width: 0;
		padding: var(--s-4) var(--s-5);
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		color: var(--ink);
		text-decoration: none;
	}
	.link {
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-2) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			box-shadow: var(--e-2);
			transform: translateY(var(--lift));
		}
	}
	.link:active {
		transform: scale(0.98);
	}
	.label {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		flex-shrink: 0;
	}
	.value {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
	}
	.pending {
		color: var(--ink3);
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
