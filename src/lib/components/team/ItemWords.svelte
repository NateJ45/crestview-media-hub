<script lang="ts">
	// "Words": the planner's own words under one item of this Sunday's order (docs/DESIGN.md
	// "Words under an item"). A fold, shut until asked for, so the cue panel and the list stay
	// short. Inside: the blocking chart's row for the item, cell by cell under its column's
	// name, then the lines of her document between this heading and the next, drawn as text by
	// DocText exactly as written. A long passage shows its first lines with "Show all".
	import Icon from '#lib/components/Icon.svelte';
	import { wordLines } from '#lib/worship-words.js';
	import DocText from './DocText.svelte';

	let {
		words,
		chart,
		open = $bindable(false),
		/** Lines shown before "Show all" (0 = never clamp). */
		clamp = 8,
		/** The cue panel: a slimmer row, and the words come into view when opened. */
		panel = false
	}: {
		words?: string;
		chart?: { label: string; value: string }[];
		open?: boolean;
		clamp?: number;
		panel?: boolean;
	} = $props();

	let el = $state<HTMLDetailsElement>();
	/** Opened in the cue panel: bring the words into the panel's view (it scrolls inside itself). */
	function shown() {
		if (!panel || !el?.open) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		el.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
	}

	const lines = $derived(wordLines(words));
	const long = $derived(clamp > 0 && lines > clamp + 2);
	let all = $state(false);
	const count = $derived(
		[lines ? `${lines} ${lines === 1 ? 'line' : 'lines'}` : '', chart?.length ? 'chart row' : '']
			.filter(Boolean)
			.join(', ')
	);
</script>

{#if words || chart?.length}
	<details class="iw" class:panel bind:open bind:this={el} ontoggle={shown}>
		<summary>
			<span class="iw-chev" aria-hidden="true"><Icon name="chevron" size={16} stroke={2.4} /></span>
			Words
			<span class="iw-n">{count}</span>
		</summary>
		<div class="iw-body">
			{#if chart?.length}
				<dl class="iw-chart" aria-label="Blocking chart">
					{#each chart as c, i (i)}
						<div>
							<dt>{c.label || 'Blocking'}</dt>
							<dd>{c.value}</dd>
						</div>
					{/each}
				</dl>
			{/if}
			{#if words}
				<div class="iw-words" class:clamped={long && !all} style:--iw-lines={clamp}>
					<DocText text={words} />
				</div>
				{#if long}
					<button type="button" class="iw-all" aria-expanded={all} onclick={() => (all = !all)}>
						{all ? 'Show less' : `Show all ${lines} lines`}
					</button>
				{/if}
			{/if}
		</div>
	</details>
{/if}

<style>
	.iw {
		min-width: 0;
	}
	.iw summary {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-2) 0 0;
		border-radius: var(--r-sm);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		list-style: none;
	}
	.iw.panel summary {
		min-height: var(--btn-h-sm);
	}
	.iw summary::-webkit-details-marker {
		display: none;
	}
	.iw summary:focus-visible,
	.iw-all:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.iw-chev {
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.iw[open] .iw-chev {
		transform: rotate(90deg);
	}
	/* One line always: the cue panel is narrow, and a second line costs a cue its place. */
	.iw summary {
		max-width: 100%;
	}
	.iw-n {
		min-width: 0;
		overflow: hidden;
		color: var(--ink3);
		font-weight: var(--w-regular);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.iw-body {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
	}
	/* Column name, then the cell beside it: one line per cell, the names in one column. */
	.iw-chart {
		display: grid;
		gap: var(--s-h) var(--s-3);
		grid-template-columns: max-content minmax(0, 1fr);
		margin: 0;
	}
	.iw-chart:not(:last-child) {
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.iw-chart div {
		display: contents;
	}
	.iw-chart dt {
		color: var(--ink3);
	}
	.iw-chart dd {
		margin: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	/* The first lines only: the cut is a soft edge, and "Show all" is right under it. */
	.iw-words.clamped {
		max-height: calc(var(--iw-lines) * 1.5em + var(--s-2));
		overflow: hidden;
		mask-image: linear-gradient(to bottom, #000 calc(100% - 2.25em), transparent);
	}
	.iw-all {
		justify-self: start;
		min-height: var(--btn-h-sm);
		padding: 0 var(--s-2) 0 0;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.iw-chev {
			transition: none;
		}
	}
</style>
