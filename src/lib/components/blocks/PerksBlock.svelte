<script lang="ts">
	// "What you get": what a volunteer takes away, written for teenagers and their parents (skills,
	// service hours, something for a résumé or a college application). Polish pass (2026-12-05, after Vanta's
	// and Dropbox's benefits sections on Mobbin): one composition, not a bento of boxes. The first
	// item is the lead, a dark panel with its title at statement size; the rest are a ruled list
	// beside it (two columns from 1024px, one under it on phones), each a title and a sentence
	// under a hairline. No boxes round the small items and no swipe row: the page has enough
	// carousels, and four short rows read faster than they swipe. A link under it goes to the
	// under-18s answer. Nothing moves but the page's own scroll reveal. With `art: 'booth'` the lead
	// shows what its words name (2027-01-02, after Please Call Me Champ's drawing beside a ruled list
	// and PDA's picture under its heading, both on Details): the hub's own drawings of the desk, the
	// camera, the stream laptop and the slides, set as one group like a table in the booth.
	import type { PerksBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { sketchUrl, type SketchName } from '#lib/sketches.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: PerksBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const items = $derived(block.items.filter((i) => i.title.trim()).slice(0, 6));
	/** Back to front. The panel is navy in both themes, so always the drawings made for the dark. */
	const BOOTH: SketchName[] = ['slides', 'camera', 'stream', 'sound'];
</script>

<section class="perks" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>
	{#if items.length}
		<div class="grid" data-n={items.length}>
			<div class="lead" class:drawn={block.art === 'booth'}>
				{#if block.art === 'booth'}
					<div class="gear" aria-hidden="true">
						{#each BOOTH as name (name)}
							<img
								class={name}
								src={sketchUrl(name, 'dark')}
								alt=""
								width="240"
								height="240"
								loading="lazy"
								decoding="async"
							/>
						{/each}
					</div>
				{/if}
				<div class="say">
					<h3>{items[0].title}</h3>
					<p>{items[0].text}</p>
				</div>
			</div>
			{#if items.length > 1}
				<ul class="rest" role="list">
					{#each items.slice(1) as item, i (i)}
						<li>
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
		gap: var(--pub-stack-2);
		grid-template-columns: minmax(0, 1fr);
		align-items: stretch;
	}
	/* The lead: the one dark panel, its words set low and large. */
	.lead {
		display: grid;
		align-content: end;
		gap: var(--s-6);
		min-height: 14rem;
		padding: var(--pub-card-pad);
		/* A card's corner while it runs the column's full width (the spacing audit keeps 16px and
		   over for the page's inset panels); the larger corner comes with the larger panel. */
		border-radius: var(--r-lg);
		background: var(--pub-stage);
		min-width: 0;
	}
	.say {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	/* One group, sized by its box: each drawing's place is a share of it, so nothing shifts. */
	.gear {
		position: relative;
		width: 100%;
		max-width: 18rem;
		aspect-ratio: 400 / 232;
	}
	.gear img {
		position: absolute;
		height: auto;
	}
	.slides {
		inset: -12% auto auto 49%;
		width: 43%;
	}
	.camera {
		inset: -4.5% auto auto -5%;
		width: 48.5%;
	}
	.stream {
		inset: 18% auto auto 57%;
		width: 48.5%;
	}
	.sound {
		inset: 21% auto auto 14.5%;
		width: 56.5%;
	}
	.lead h3 {
		margin: 0;
		max-width: 9em;
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--pub-on-stage);
		text-wrap: balance;
	}
	.lead p {
		margin: 0;
		max-width: 26em;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	/* The rest: a ruled list, a title and one sentence under each hairline. */
	.rest {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		column-gap: var(--pub-stack-2);
		align-content: stretch;
		min-width: 0;
	}
	.rest li {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding-block: var(--s-5) var(--s-6);
		border-top: 1px solid var(--pub-rule);
		min-width: 0;
	}
	.rest h3 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-tight);
		color: var(--pub-ink);
	}
	.rest p {
		margin: 0;
		max-width: 30em;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}
	@media (min-width: 640px) {
		.rest {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		/* Halves, so the words keep a readable line on a small tablet. */
		.drawn {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: end;
		}
		.gear {
			order: 1;
			justify-self: end;
			max-width: 24rem;
		}
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--pub-stack-3);
		}
		.grid[data-n='1'] {
			grid-template-columns: minmax(0, 1fr);
		}
		.lead {
			min-height: 26rem;
			border-radius: var(--r-xl);
		}
		.drawn {
			grid-template-columns: minmax(0, 1fr);
		}
		.gear {
			order: 0;
			justify-self: start;
			max-width: 30rem;
		}
		/* Rows share the panel's height, so the last rule sits on the panel's foot. */
		.rest {
			grid-auto-rows: 1fr;
		}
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
