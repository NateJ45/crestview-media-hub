<script lang="ts">
	// What someone asked for, after the sign-up form is sent: labelled rows, the label quiet and
	// the answer in ink. One look for the Try dialog's done state and /try/thanks. The rows come
	// from tryReceipt (./helpers.ts); with none, draw nothing (the caller checks).
	import type { ReceiptRow } from './helpers.js';

	let { rows, measure = false }: { rows: ReceiptRow[]; measure?: boolean } = $props();
</script>

<dl class="receipt" class:measure>
	{#each rows as row (row.label)}
		<div>
			<dt>{row.label}</dt>
			<dd>{row.value}</dd>
		</div>
	{/each}
</dl>

<style>
	.receipt {
		justify-self: stretch;
		display: grid;
		margin: 0;
		border-top: 1px solid var(--ln);
	}
	/* On a full page the rows keep to a reading width; in the dialog they fill it. */
	.measure {
		max-width: 26rem;
	}
	.receipt div {
		display: flex;
		justify-content: space-between;
		gap: var(--s-4);
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		text-align: right;
		overflow-wrap: anywhere;
	}
</style>
