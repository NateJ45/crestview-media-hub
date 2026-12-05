<script lang="ts">
	// "Latest sermons" on Watch: what Subsplash lists, read by the 5-minute pull (subsplash.ts) and
	// passed in as live data, never stored in the page. PageBlocks draws this only while the feed is
	// on and has read something, so with the feed off the page is exactly as it was.
	//
	// Layout (picks 2026-12-04, Mobbin): the newest sermon leads as a big card with a "Latest" chip
	// on its picture (Going's "Most recent", Meetup's event chip), the older ones run as a ruled list
	// beside it from 1024px (Going), each with its date above the title (NYT podcasts). The next live
	// stream is a date block, big day and month, beside the heading (Square's event card). A sermon
	// with no picture gets a drawn panel, never "picture to come". DESIGN.md "Latest sermons block".
	import type { SermonsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { SERMONS_MAX, type SubsplashLive } from '#lib/subsplash.js';
	import InlineText from './InlineText.svelte';

	let { block, feed }: { block: SermonsBlock; feed: SubsplashLive } = $props();
	const headId = $derived(`${block.id}-h`);
	const shown = $derived(
		feed.sermons.slice(0, Math.max(1, Math.min(SERMONS_MAX, block.count ?? 4)))
	);
	const [lead, ...rest] = $derived(shown);

	// A sermon's day is a calendar date: read it as noon UTC so no time zone moves it.
	const dayWords = (iso: string, weekday = true) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			timeZone: 'UTC',
			...(weekday ? { weekday: 'long' as const } : {}),
			month: 'long',
			day: 'numeric'
		});
	const part = (iso: string, o: Intl.DateTimeFormatOptions) =>
		new Date(iso).toLocaleString('en-US', { timeZone: CHURCH_TZ, ...o });
</script>

{#snippet pic(thumb: string | null, size: number)}
	{#if thumb}
		<img src={thumb} alt="" loading="lazy" decoding="async" />
	{:else}
		<span class="panel" aria-hidden="true"><Icon name="play" {size} /></span>
	{/if}
{/snippet}

<section class="sermons" id={block.id} aria-labelledby={headId}>
	<div class="top">
		<div class="intro">
			<h2 id={headId} class="pub-display-2">{block.title}</h2>
			{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
		</div>
		{#if feed.next}
			{@const at = feed.next.startsAt}
			<p class="next">
				<span class="cal" aria-hidden="true">
					<span class="cal-month">{part(at, { month: 'short' })}</span>
					<span class="cal-day">{part(at, { day: 'numeric' })}</span>
				</span>
				<span class="next-words">
					<span class="next-label">Next live stream</span>
					<span class="next-title">{feed.next.title}</span>
					<time class="next-when" datetime={at}>
						{part(at, { weekday: 'long', month: 'long', day: 'numeric' })} at
						{part(at, { hour: 'numeric', minute: '2-digit' })}
					</time>
				</span>
			</p>
		{/if}
	</div>

	{#if lead}
		<div class="body" class:solo={!rest.length}>
			<a class="lead" href={lead.href}>
				<span class="pic">
					{@render pic(lead.thumb, 36)}
					<span class="chip">Latest</span>
				</span>
				<span class="words">
					<time class="date" datetime={lead.date}>{dayWords(lead.date)}</time>
					<span class="lead-title">{lead.title}</span>
					<span class="watch">Watch on Subsplash <Icon name="arrow-right" size={16} /></span>
				</span>
			</a>
			{#if rest.length}
				<ul class="rows" role="list">
					{#each rest as s (s.id)}
						<li>
							<a class="row" href={s.href}>
								<span class="pic small">{@render pic(s.thumb, 20)}</span>
								<span class="words">
									<time class="date" datetime={s.date}>{dayWords(s.date, false)}</time>
									<span class="row-title">{s.title}</span>
								</span>
								<span class="go" aria-hidden="true"><Icon name="arrow-right" size={18} /></span>
							</a>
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
	.sermons {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--pub-stack-2);
		align-items: end;
	}
	@media (min-width: 1024px) {
		.top {
			grid-template-columns: minmax(0, 1fr) auto;
		}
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

	/* Next live stream: a date block (month over a big day) and its words. */
	.next {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		max-width: 34em;
	}
	.cal {
		display: grid;
		flex: none;
		place-items: center;
		align-content: center;
		width: 4.5rem;
		aspect-ratio: 1;
		border-radius: var(--r-lg);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
	}
	.cal-month {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--pub-quiet-on-stage);
	}
	.cal-day {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		font-variant-numeric: tabular-nums;
	}
	.next-words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.next-label {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	.next-title {
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.next-when {
		font-size: var(--t-sm);
		color: var(--pub-ink);
	}

	/* The newest leads; the rest run beside it as a ruled list from 1024px. */
	.body {
		display: grid;
		gap: var(--pub-grid-gap);
	}
	@media (min-width: 1024px) {
		.body:not(.solo) {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: start;
		}
		.body.solo .lead {
			max-width: 46rem;
		}
	}
	.lead,
	.row {
		color: var(--pub-ink);
		text-decoration: none;
	}
	.lead {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-xl);
		background: var(--pub-paper);
		box-shadow: var(--ring);
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.lead:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--pub-accent);
	}
	.lead:focus-visible,
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pic {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--pub-stage);
	}
	.pic img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.panel {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--pub-quiet-on-stage);
	}
	.chip {
		position: absolute;
		top: var(--s-2);
		left: var(--s-2);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--pub-paper);
		color: var(--pub-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.words {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		min-width: 0;
	}
	.lead .words {
		padding: 0 var(--s-1) var(--s-1);
	}
	.date {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	.lead-title {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	@media (min-width: 640px) {
		.lead-title {
			font-size: var(--t-xl);
		}
	}
	.watch {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.watch :global(svg),
	.go :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}

	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	/* The space sits outside each link, so two rows are never touching targets. */
	.rows li {
		padding-block: var(--s-2);
	}
	.rows li + li {
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	.row {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding-block: var(--s-1);
		border-radius: var(--r-sm);
	}
	/* A narrow phone keeps the title room to breathe: a smaller picture. */
	@media (max-width: 479.98px) {
		.row {
			grid-template-columns: 5.5rem minmax(0, 1fr) auto;
		}
	}
	@media (min-width: 1024px) {
		.rows li:first-child,
		.rows li:first-child .row {
			padding-top: 0;
		}
	}
	.pic.small {
		border-radius: var(--r-sm);
	}
	.row-title {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.go {
		color: var(--pub-quiet);
	}
	.row:hover .row-title {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.row:hover .go {
		color: var(--acc);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.lead:hover .pic img,
		.row:hover .pic img {
			transform: scale(1.03);
		}
		.lead:hover .watch :global(svg),
		.row:hover .go :global(svg) {
			transform: translateX(3px);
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
