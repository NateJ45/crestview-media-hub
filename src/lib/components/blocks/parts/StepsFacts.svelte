<script lang="ts">
	// A row of facts (label and sentence) as numbered columns on one hairline: three across from
	// 1024px. Large quiet numerals, no boxes.
	import type { StepsBlock } from '#lib/blocks/types.js';

	let { block }: { block: StepsBlock } = $props();
</script>

<dl class="facts">
	{#each block.items as f, i (f.title)}
		<div class="fact">
			<span class="n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
			<dt class="pub-title">{f.title}</dt>
			<dd>{f.text}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		display: grid;
		margin: 0;
		border-top: 1px solid var(--pub-rule);
	}
	.fact {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		padding-block: var(--s-6);
	}
	.fact + .fact {
		border-top: 1px solid var(--pub-rule);
	}
	.n {
		font-family: var(--sans);
		font-size: var(--pub-display-2);
		font-weight: var(--w-regular);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet);
	}
	dd {
		margin: 0;
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}

	@media (min-width: 1024px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.fact {
			padding: var(--s-6) var(--s-8) var(--s-6) 0;
		}
		.fact + .fact {
			border-top: 0;
			padding-left: var(--s-8);
		}
	}
</style>
