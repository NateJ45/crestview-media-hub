<script lang="ts" generics="T extends { date: string }">
	// Dated rows under day headings (the Monarch-style agenda, DESIGN.md "Day groups"): one
	// small heading per day, "Today" marked with a word and an accent edge, and the rows below.
	// Rows come from the `row` snippet and sit in a normal `ui-list`. Items keep their order;
	// pass them already sorted. Nothing here is a link or a control of its own.
	import type { Snippet } from 'svelte';
	import { groupByDay } from '#lib/day-groups.js';

	let {
		items,
		today,
		row,
		label = 'By day'
	}: {
		items: T[];
		/** Today as YYYY-MM-DD (from the server, so the page and the list agree). */
		today: string;
		row: Snippet<[T]>;
		/** Names the grouped list for a screen reader. */
		label?: string;
	} = $props();

	const groups = $derived(groupByDay(items, today));
</script>

<div class="days" role="group" aria-label={label}>
	{#each groups as g (g.date)}
		<section class="day" class:today={g.today}>
			<h3 class="dh">
				<span class="d">{g.label}</span>
				{#if g.sub}<span class="s">{g.sub}</span>{/if}
			</h3>
			<ul class="ui-list">
				{#each g.items as item, i (i)}
					{@render row(item)}
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.days {
		display: flex;
		flex-direction: column;
	}
	.dh {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-2) var(--card-pad, var(--s-4));
		background: var(--sf2);
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.day:first-child .dh {
		border-top: 0;
	}
	.s {
		font-weight: var(--w-medium);
	}
	/* Today: the word is the marker; the edge and the ink only back it up. */
	.today .dh {
		color: var(--ink);
		box-shadow: inset 4px 0 0 var(--acc);
	}
</style>
