<script lang="ts">
	// A short run of label and value rows inside a card (docs/DESIGN.md "Insights pages"): the
	// label on the left, the figure right aligned in tabular numbers, a hairline between rows.
	// For two to six figures that belong to one card; never a second bordered box inside it.
	let {
		items,
		label
	}: {
		items: { label: string; value: string | number; hint?: string }[];
		/** What the list is, for a screen reader. */
		label?: string;
	} = $props();
</script>

<dl class="facts" aria-label={label}>
	{#each items as f (f.label)}
		<div>
			<dt>
				{f.label}
				{#if f.hint}<small>{f.hint}</small>{/if}
			</dt>
			<dd>{f.value}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		margin: 0;
		display: flex;
		flex-direction: column;
	}
	.facts > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: var(--row-table);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	dt {
		display: flex;
		flex-direction: column;
		color: var(--ink2);
		min-width: 0;
	}
	dt small {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	dd {
		margin: 0;
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		text-align: right;
		white-space: nowrap;
	}
</style>
