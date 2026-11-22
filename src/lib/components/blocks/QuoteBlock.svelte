<script lang="ts">
	// A few words someone said, in the serif, with who said it. Not on any page by default.
	import type { QuoteBlock } from '#lib/blocks/types.js';

	let { block }: { block: QuoteBlock } = $props();
</script>

<figure class="quote {block.span ?? ''}">
	<blockquote>
		<p>{block.text}</p>
	</blockquote>
	{#if block.cite}<figcaption>{block.cite}</figcaption>{/if}
</figure>

<style>
	.quote {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-6) var(--s-5);
		border-left: 4px solid var(--sky);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	blockquote {
		margin: 0;
	}
	p {
		font-family: var(--serif);
		font-size: var(--t-xl);
		line-height: 1.35;
		text-wrap: balance;
	}
	figcaption {
		font-weight: 600;
		color: var(--ink2);
	}
</style>
