<script lang="ts">
	// Verse of the day. The NRSV notice is not a field: it must always show with the verse.
	import type { VerseBlock } from '#lib/blocks/types.js';
	import { verse } from '#lib/content/hub.js';

	let { block }: { block: VerseBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section
	class="verse-card {block.span ?? ''}"
	class:big={!block.span}
	id={block.id}
	aria-labelledby={headId}
>
	<h2 id={headId}>{block.title}</h2>
	<blockquote class="verse">
		<p>{block.text}</p>
		<footer>{block.reference}</footer>
	</blockquote>
	<p class="notice">{verse.notice}</p>
</section>

<style>
	/* The verse is a quiet moment, not a card like the others: navy, serif, no header row. */
	.verse-card {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--chrome);
		color: var(--side-ink-strong);
	}
	/* Inner pages (no span): a large pull verse on navy with room around it. */
	.verse-card.big {
		padding: var(--s-10) var(--s-6);
		border-radius: var(--r-xl);
	}
	.big .verse p {
		font-size: var(--t-display);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
	}
	@media (min-width: 1024px) {
		.verse-card.big {
			padding: var(--s-16) var(--s-12);
		}
	}
	.verse-card h2 {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--side-label);
	}
	.verse {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	.verse p {
		font-family: var(--serif);
		font-size: var(--t-xl);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.verse footer {
		font-weight: var(--w-semi);
		color: var(--side-ink);
	}
	/* The NRSV notice must stay with the verse; it is a footnote, the one place text goes
	   below 16px (DESIGN.md "Type"). */
	.notice {
		margin-top: auto;
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
		font-size: var(--t-xs);
		line-height: var(--lh-body);
		color: var(--side-label);
	}
</style>
