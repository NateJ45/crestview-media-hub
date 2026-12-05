<script lang="ts">
	// "Sundays you could shadow": the next ordinary Sundays from the rota mirror, dates and service
	// times only (no slot, gap or name). Each tile is a /try?sunday= link, so the shell opens the
	// "Try a Sunday" dialog with that date filled in (and /try itself without scripts). A strip of
	// date tiles, after the catalogue's calendar month strip. Round 2: below 768px the tiles are
	// one swipeable strip (after the catalogue's bills-date-picker-widget): scroll-snap, the next
	// tile peeking in from the edge so it reads as more, every tile a link so Tab walks it (the
	// browser scrolls the focused one into view). From 768px the tiles sit in rows as before.
	// DESIGN.md "Recruiting blocks".
	import type { LiveData, ShadowSundaysBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { withAmPm } from '#lib/team.js';
	import InlineText from './InlineText.svelte';

	let { block, sundays }: { block: ShadowSundaysBlock; sundays: NonNullable<LiveData['sundays']> } =
		$props();
	const headId = $derived(`${block.id}-h`);
	const shown = $derived(sundays.slice(0, Math.max(2, Math.min(8, block.count ?? 4))));
	const times = (s: (typeof sundays)[number]) =>
		s.services.map((x) => withAmPm(x.time)).join(' and ');
</script>

<section class="shadow" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>
	{#if shown.length}
		<ul class="tiles" role="list" aria-label="Sundays you could shadow">
			{#each shown as s, i (s.isoDate)}
				<li>
					<!-- Named by its own words, so "Pick this one" works for voice control (WCAG 2.5.3). -->
					<a class="tile" href="/try?sunday={s.isoDate}">
						<span class="month">
							{s.month}{#if i === 0}<span class="visually-hidden">, </span><span class="next">
									Next
								</span><span class="visually-hidden">,</span>{/if}
						</span>
						<span class="day">{s.day}</span>
						<span class="dow">Sunday</span>
						<span class="times">{times(s)}</span>
						<span class="pick">
							<!-- One flex item for the words, so the row's gap is not added to the space. -->
							<span>Pick<span class="long">&nbsp;this one</span></span>
							<Icon name="arrow-right" size={16} />
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{block.emptyText}</p>
	{/if}
	<p class="act">
		<a class="link" href={block.button.href}>
			{block.button.label}<Icon name="arrow-right" size={18} />
		</a>
	</p>
</section>

<style>
	/* Beside a self-spaced band the frame adds no space, so the section brings its own. */
	:global(.page-wrap[data-rhythm='flush']) > .shadow {
		padding-block: var(--pub-section);
	}
	/* After the first-Sunday band (same surface, its own padding) the gap is already there. */
	:global(.page-wrap[data-rhythm='flush'] > .day) + .shadow {
		padding-top: 0;
	}
	.shadow {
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
	.lede,
	.empty {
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
	/* Phone: one strip that runs to the screen edge (out through the page gutter), tiles about
	   2.4 to a screen so the third peeks in, snapping to the gutter line. */
	.tiles {
		list-style: none;
		margin: 0 calc(-1 * var(--pub-gutter));
		padding: var(--s-1) var(--pub-gutter) var(--s-3);
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: calc((100% - 2 * var(--pub-gutter) - 2 * var(--pub-grid-gap)) / 2.4);
		gap: var(--pub-grid-gap);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--pub-gutter);
		scrollbar-width: none;
	}
	.tiles::-webkit-scrollbar {
		display: none;
	}
	.tiles li {
		scroll-snap-align: start;
		min-width: 0;
	}
	@media (min-width: 720px) {
		.tiles {
			margin: 0;
			padding: 0;
			grid-auto-flow: row;
			grid-auto-columns: auto;
			grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
			overflow: visible;
			scroll-snap-type: none;
		}
	}
	.tile {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		height: 100%;
		min-height: 44px;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-paper);
		box-shadow: var(--ring);
		color: var(--pub-ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.tile:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--pub-accent);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.tile:hover {
			transform: translateY(-2px);
		}
		.tile:hover .pick :global(svg) {
			transform: translateX(3px);
		}
	}
	.tile:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	/* The nearest Sunday leads, like the picked day in a date strip: filled in the accent. */
	.tiles li:first-child .tile {
		background: color-mix(in srgb, var(--pub-accent) 14%, var(--pub-paper));
		box-shadow: inset 0 0 0 var(--ring-w-1)
			color-mix(in srgb, var(--pub-accent) 45%, var(--pub-rule));
	}
	.next {
		justify-self: start;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--pub-ink);
		background: color-mix(in srgb, var(--pub-accent) 30%, transparent);
	}
	.month {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	.day {
		font-size: var(--pub-display-2);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
	}
	.dow {
		font-weight: var(--w-semi);
	}
	.times {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}
	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	/* A phone tile is narrow: "Pick" alone, so the arrow stays on its line. */
	.long {
		display: none;
	}
	@media (min-width: 720px) {
		.long {
			display: inline;
		}
	}
	.pick :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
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
