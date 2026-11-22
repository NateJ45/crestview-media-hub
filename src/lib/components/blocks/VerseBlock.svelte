<script lang="ts">
	// Verse of the day. The NRSV notice is not a field: it must always show with the verse.
	import type { VerseBlock } from '#lib/blocks/types.js';
	import { verse } from '#lib/content/hub.js';

	let { block }: { block: VerseBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="verse-card {block.span ?? ''}" aria-labelledby={headId}>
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
	.verse-card h2 {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--side-label);
	}
	.verse {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	.verse p {
		font-family: var(--serif);
		font-size: clamp(24px, 1.8vw, 30px);
		line-height: 1.3;
		text-wrap: balance;
	}
	.verse footer {
		font-weight: 600;
		color: var(--side-ink);
	}
	/* The NRSV notice must stay with the verse; it is a footnote, the one place text goes
	   below 16px (DESIGN.md "Type"). */
	.notice {
		margin-top: auto;
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
		font-size: 13px;
		line-height: 1.45;
		color: var(--side-label);
	}
</style>
