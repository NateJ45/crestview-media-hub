<script lang="ts">
	// One paragraph on a soft tinted card; links and bold come from the inline Markdown.
	import type { TextBlock } from '#lib/blocks/types.js';
	import Card from '#lib/components/ui/Card.svelte';
	import InlineText from './InlineText.svelte';

	let { block }: { block: TextBlock } = $props();
</script>

<Card tone="tint" class={block.span ?? ''}>
	<p class="credit" id={block.id}><InlineText text={block.text} /></p>
</Card>

<style>
	.credit {
		max-width: 40rem;
		font-size: var(--t-base);
		line-height: var(--lh-read);
		color: var(--ink2);
	}
	.credit :global(a) {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
</style>
