<script lang="ts">
	// Label-over-value facts at the top of an event or shoot sheet (When, Where, Team, Notes):
	// a small grey label, the value under it in plain words. Empty values are left out.
	let { rows }: { rows: { label: string; value: string | null | undefined; pre?: boolean }[] } =
		$props();
	const shown = $derived(rows.filter((r) => !!r.value));
</script>

<dl class="facts">
	{#each shown as r (r.label)}
		<div class="f">
			<dt>{r.label}</dt>
			<dd class:pre={r.pre}>{r.value}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--s-3) var(--s-4);
		margin: 0;
	}
	.f {
		min-width: 0;
	}
	dt {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.pre {
		white-space: pre-line;
	}
	.f:has(.pre) {
		grid-column: 1 / -1;
	}
</style>
