<script lang="ts">
	// A few words someone said, in the serif, with who said it. Not on any page by default.
	import type { QuoteBlock } from '#lib/blocks/types.js';
	import { lineReveal } from '#lib/components/public/page-motion.js';

	let { block }: { block: QuoteBlock } = $props();
</script>

<figure class="quote {block.span ?? ''}" class:big={!block.span}>
	<blockquote>
		<p use:lineReveal={{ skip: !!block.span }}>{block.text}</p>
	</blockquote>
	{#if block.cite}<figcaption>{block.cite}</figcaption>{/if}
</figure>

<style>
	/* Inner pages (no span): a pull quote, big and open, with a rule above. */
	.quote.big {
		padding: var(--s-8) 0 0;
		border-left: 0;
		border-top: 4px solid var(--sky);
		border-radius: 0;
		background: transparent;
		box-shadow: none;
		gap: var(--s-5);
	}
	.big p {
		font-size: clamp(2rem, 5.5vw, 4.25rem);
		line-height: 1.12;
		letter-spacing: -0.015em;
		max-width: 22em;
		overflow-wrap: break-word;
	}
	.big figcaption {
		font-size: var(--t-md);
	}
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
