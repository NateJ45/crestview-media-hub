<script lang="ts">
	// Label and value pairs about one document (its state, when it was saved, who sees it), for
	// a narrow column. A `tone` draws the value as a worded badge; `wide` gives a sentence the
	// whole line under its label. Values wrap, never cut.
	import { Badge } from '#lib/components/ui/index.js';

	type Tone = 'neutral' | 'info' | 'ok' | 'warn';
	let { rows }: { rows: { label: string; value: string; tone?: Tone; wide?: boolean }[] } =
		$props();
</script>

<dl>
	{#each rows as r (r.label)}
		<div class:wide={r.wide}>
			<dt>{r.label}</dt>
			<dd>
				{#if r.tone}<Badge tone={r.tone}>{r.value}</Badge>{:else}{r.value}{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	dl {
		display: grid;
		gap: var(--s-2);
		margin: 0;
	}
	div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: var(--s-3);
		align-items: baseline;
	}
	div.wide {
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-1);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
