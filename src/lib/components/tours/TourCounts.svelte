<script lang="ts">
	// Insights: how many people finished, skipped or put away each tour and tip, and how many
	// turned them off. Counts only, never who.
	import Card from '../ui/Card.svelte';
	import { plural } from '#lib/format.js';
	import type { TourCounts } from '#lib/server/tours.js';

	let { counts }: { counts: TourCounts } = $props();

	const used = $derived(counts.items.filter((c) => c.finished + c.skipped + c.notNow > 0));
</script>

<Card
	title="Tours and tips"
	sem="get-set-up"
	figure={`${plural(counts.off, 'person', 'people')} turned them off`}
	pad={used.length ? 'flush' : 'line'}
>
	{#if used.length}
		<div class="scroll">
			<table>
				<caption class="visually-hidden">
					People who finished, skipped or put away each tour and tip. No names.
				</caption>
				<thead>
					<tr>
						<th scope="col">Tour or tip</th>
						<th scope="col">Finished</th>
						<th scope="col">Skipped</th>
						<th scope="col">Not now</th>
					</tr>
				</thead>
				<tbody>
					{#each used as c (c.item)}
						<tr>
							<th scope="row">
								{c.name}{c.kind === 'tip' ? ' (tip)' : c.kind === 'week' ? ' (first week)' : ''}
							</th>
							<td>{c.finished}</td>
							<td>{c.skipped}</td>
							<td>{c.notNow}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		Nobody has been offered a tour yet.
	{/if}
</Card>

<style>
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		height: 44px;
		padding: var(--s-1) var(--s-3);
		border-bottom: 1px solid var(--ln);
		text-align: right;
	}
	tr > :first-child {
		padding-left: var(--card-pad);
		text-align: left;
	}
	tr > :last-child {
		padding-right: var(--card-pad);
	}
	thead th {
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	tbody th {
		font-weight: var(--w-semi);
	}
	tbody tr:last-child > * {
		border-bottom: 0;
	}
</style>
