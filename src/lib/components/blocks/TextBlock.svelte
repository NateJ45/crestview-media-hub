<script lang="ts">
	// One paragraph on a soft tinted card; links and bold come from the inline Markdown.
	import type { TextBlock } from '#lib/blocks/types.js';
	import { Card } from '#lib/components/ui/index.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: TextBlock } = $props();
</script>

<Card tone="tint" class={block.span ?? ''}>
	<p class="credit"><InlineText text={block.text} /></p>
</Card>

<style>
	.credit {
		max-width: 40rem;
		font-size: var(--t-base);
		line-height: 1.55;
		color: var(--ink2);
	}
	.credit :global(a) {
		color: var(--acc);
		font-weight: 600;
	}
</style>
