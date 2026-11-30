<script lang="ts">
	// A row of facts (label and sentence) as numbered columns between hairlines: three across
	// from 1024px.
	import type { StepsBlock } from '#lib/blocks/types.js';

	let { block }: { block: StepsBlock } = $props();
</script>

<dl class="facts">
	{#each block.items as f, i (f.title)}
		<div class="fact">
			<span class="n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
			<dt>{f.title}</dt>
			<dd>{f.text}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		display: grid;
		margin: 0;
	}
	.fact {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		padding-block: var(--s-6);
		border-top: 2px solid var(--ink);
	}
	.n {
		font-family: var(--sans);
		font-size: clamp(2.5rem, 5vw, 4rem);
		font-weight: 500;
		line-height: 1;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
		color: var(--sky);
	}
	dt {
		font-family: var(--sans);
		font-weight: 500;
		font-size: clamp(1.5rem, 2.6vw, 2.25rem);
		line-height: 1.12;
		letter-spacing: -0.02em;
		text-wrap: balance;
		color: var(--ink);
	}
	dd {
		margin: 0;
		letter-spacing: -0.01em;
		text-wrap: pretty;
		font-size: var(--t-md);
		line-height: 1.5;
		color: var(--ink2);
	}

	@media (min-width: 1024px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-10);
		}
	}
</style>
