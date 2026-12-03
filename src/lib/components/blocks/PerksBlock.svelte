<script lang="ts">
	// "What you get": what a volunteer takes away, written for teenagers and their parents (skills,
	// service hours, something for a CV or a college form). A small bento after the catalogue's
	// "scaling successful companies" grid: the first card big and dark, the rest plain cards. A
	// link under it goes to the under-18s answer. Nothing moves but the page's own scroll reveal.
	// Round 2: below 640px the lead card stands alone and the small cards are one swipeable
	// snap row under it (the next card peeks in), instead of a stack about 1000px tall; from
	// 640px the small cards' list steps aside (display: contents) and the bento is as before.
	import type { PerksBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import InlineText from './InlineText.svelte';

	let { block }: { block: PerksBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const items = $derived(block.items.filter((i) => i.title.trim()).slice(0, 6));
</script>

<section class="perks" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>
	{#if items.length}
		<div class="grid" data-n={items.length}>
			<div class="card lead">
				<h3>{items[0].title}</h3>
				<p>{items[0].text}</p>
			</div>
			{#if items.length > 1}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<ul class="rest" role="list" tabindex="0" aria-label="More of what you get">
					{#each items.slice(1) as item, i (i)}
						<li class="card">
							<h3>{item.title}</h3>
							<p>{item.text}</p>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
	{#if block.link}
		<p class="act">
			<a class="link" href={block.link.href}>
				{block.link.label}<Icon name="arrow-right" size={18} />
			</a>
		</p>
	{/if}
</section>

<style>
	/* Beside a self-spaced band the frame adds no space, so the section brings its own. */
	:global(.page-wrap[data-rhythm='flush']) > .perks {
		padding-block: var(--pub-section);
	}
	.perks {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.intro {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 46rem;
	}
	h2 {
		margin: 0;
	}
	.lede {
		margin: 0;
		max-width: 34em;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}
	.lede :global(strong) {
		color: var(--pub-ink);
		font-weight: var(--w-semi);
	}
	.grid {
		display: grid;
		gap: var(--pub-grid-gap);
		grid-template-columns: minmax(0, 1fr);
	}
	/* Phone: the small cards in one row out to the screen edge, about 1.25 to a screen. */
	.rest {
		list-style: none;
		margin: 0 calc(-1 * var(--pub-gutter));
		padding: 0 var(--pub-gutter) var(--s-2);
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: calc((100% - 2 * var(--pub-gutter) - var(--pub-grid-gap)) / 1.25);
		gap: var(--pub-grid-gap);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--pub-gutter);
		scrollbar-width: none;
	}
	.rest::-webkit-scrollbar {
		display: none;
	}
	.rest > li {
		scroll-snap-align: start;
	}
	/* The cards hold no links, so the row itself takes focus (arrow keys then scroll it). */
	.rest:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	@media (min-width: 640px) {
		.rest {
			display: contents;
		}
		.grid .lead {
			min-height: 14rem;
		}
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.lead {
			grid-column: 1 / -1;
		}
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		/* The big card takes two rows on the left; the rest fill around it. */
		.lead {
			grid-column: 1 / 2;
			grid-row: span 2;
		}
		.grid[data-n='1'] .lead {
			grid-column: 1 / -1;
			grid-row: auto;
		}
	}
	.card {
		display: grid;
		margin: 0;
		align-content: start;
		gap: var(--s-2);
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-paper);
		box-shadow: var(--ring);
		min-width: 0;
	}
	.card h3 {
		margin: 0;
		font-size: var(--t-lg, 1.25rem);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		color: var(--pub-ink);
	}
	.card p {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}
	.lead {
		align-content: end;
		min-height: 10rem;
		background: var(--pub-stage);
		box-shadow: none;
	}
	.lead h3 {
		font-size: var(--t-2xl);
		letter-spacing: var(--track-tight);
		color: var(--pub-on-stage);
	}
	.lead p {
		font-size: var(--t-md);
		color: var(--pub-quiet-on-stage);
	}
	.act {
		margin: 0;
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		font-weight: var(--w-bold);
		color: var(--acc);
		text-underline-offset: 3px;
	}
</style>
