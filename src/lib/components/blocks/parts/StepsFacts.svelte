<script lang="ts">
	// A row of facts (label and sentence) in sky boxes: three across from 1280px.
	import type { StepsBlock } from '#lib/blocks/types.js';

	let { block }: { block: StepsBlock } = $props();
</script>

<dl class="facts">
	{#each block.items as f (f.title)}
		<div class="fact">
			<dt>{f.title}</dt>
			<dd>{f.text}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		display: grid;
		gap: var(--s-3);
		margin: 0 0 var(--s-8);
	}
	.fact {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 25%, transparent);
	}
	dt {
		font-weight: 700;
		color: var(--ink);
	}
	dd {
		margin: var(--s-1) 0 0;
		line-height: 1.5;
		color: var(--ink2);
	}

	@media (min-width: 1280px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-4);
		}
	}
</style>
