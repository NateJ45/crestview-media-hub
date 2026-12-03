<script lang="ts">
	// The run of service as a rail: Arrive, Set up, Live, Pack down, each stage as long as it is,
	// with a "now" needle driven by the church clock (`timeline` in console.ts) on the service
	// day. Before the call or after the pack down the needle is not drawn, and the words say so.
	// The stages are always named in the list under the rail, so colour is never the only cue.
	import { onMount } from 'svelte';
	import { stageWidths, timeline, type RunInput, type StageKey } from '#lib/console.js';

	let {
		run,
		tone = 'sky',
		label = 'Run of service',
		compact = false
	}: {
		run: RunInput;
		/** A job's colour for the lit part, or sky. */
		tone?: 'sky' | 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		label?: string;
		/** A slim strip for a page header: the stages in one row, no sentence under them. */
		compact?: boolean;
	} = $props();

	let now = $state(new Date());
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 15_000);
		return () => clearInterval(t);
	});

	const tl = $derived(timeline(now, run));
	const widths = $derived(stageWidths(tl.stages));
	const order: StageKey[] = ['arrive', 'setup', 'live', 'pack'];
	const idx = $derived(tl.current ? order.indexOf(tl.current) : tl.side === 'after' ? 4 : -1);
	const colour = $derived(tone === 'sky' ? 'var(--sky)' : `var(--${tone}solid)`);
	const nowWords = $derived(
		tl.side === 'in'
			? `Now: ${tl.stages.find((s) => s.key === tl.current)?.label ?? ''}`
			: tl.side === 'before'
				? 'Not started yet'
				: tl.side === 'after'
					? 'All done for today'
					: ''
	);
</script>

<div class="tl" class:compact style:--c={colour}>
	<div
		class="bar"
		role="img"
		aria-label="{label}. {nowWords || 'Not today'}. Arrive {tl.stages[0].at}, live {tl.stages[2]
			.at}."
	>
		{#each tl.stages as s, i (s.key)}
			<span
				class="seg"
				class:past={idx > i}
				class:now={idx === i}
				style:flex="{widths[i]} 1 0"
				data-stage={s.key}
			></span>
		{/each}
		{#if tl.position !== null && tl.side === 'in'}
			<span class="needle" style:left="{(tl.position * 100).toFixed(2)}%" aria-hidden="true"></span>
		{/if}
	</div>
	<ol class="stages">
		{#each tl.stages as s, i (s.key)}
			<li class:now={idx === i} class:past={idx > i} aria-current={idx === i ? 'step' : undefined}>
				<span class="lbl">{s.label}</span>
				<span class="at readout">{s.at}</span>
				{#if idx === i}<span class={compact ? 'visually-hidden' : 'here'}>Now</span>{/if}
			</li>
		{/each}
	</ol>
	{#if nowWords && !compact}<p class="words" aria-live="off">{nowWords}</p>{/if}
</div>

<style>
	.tl {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.bar {
		position: relative;
		display: flex;
		gap: var(--s-1);
		height: 14px;
	}
	.seg {
		min-width: 6px;
		border-radius: var(--r-hair);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		transition: background-color var(--dur-3) var(--ease-out);
	}
	.seg.past,
	.seg.now {
		background: var(--c);
		box-shadow: none;
	}
	.seg.past {
		opacity: 0.55;
	}
	/* The needle: a thin bright line taller than the bar. */
	.needle {
		position: absolute;
		top: calc(var(--s-1h) * -1);
		bottom: calc(var(--s-1h) * -1);
		width: 3px;
		margin-left: calc(var(--s-h) * -1);
		border-radius: var(--r-hair);
		background: var(--ink);
		box-shadow: 0 0 0 2px var(--bg); /* raw-ok: cut-out in the page colour, not the card colour */
		transition: left var(--dur-3) var(--ease-out);
	}
	.stages {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.stages li {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
		padding-top: var(--s-2);
		border-top: 3px solid var(--ln2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.stages li.past {
		border-top-color: color-mix(in srgb, var(--c) 55%, transparent);
	}
	.stages li.now {
		border-top-color: var(--c);
		color: var(--ink);
	}
	.lbl {
		overflow-wrap: anywhere;
	}
	.at {
		font-size: var(--t-base);
		color: var(--ink);
	}
	.here {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.words {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.compact {
		gap: var(--s-2);
	}
	.compact .stages {
		grid-template-columns: repeat(4, minmax(0, 1fr));
		row-gap: 0;
	}
	.compact .stages li {
		padding-top: var(--s-1);
		border-top: 3px solid var(--ln2);
		white-space: nowrap;
	}
	.compact .stages li.past {
		border-top-color: color-mix(in srgb, var(--c) 55%, transparent);
	}
	.compact .stages li.now {
		border-top-color: var(--c);
		color: var(--ink);
	}
	.compact .at {
		font-size: var(--t-sm);
	}
	@media (max-width: 479.98px) {
		.compact .stages {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.stages {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			row-gap: var(--s-3);
		}
	}
</style>
