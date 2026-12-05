<script lang="ts">
	// "Latest sermons" on Watch: what Subsplash lists, read by the 5-minute pull (subsplash.ts) and
	// passed in as live data, never stored in the page. PageBlocks draws this only while the feed is
	// on and has read something, so with the feed off the page is exactly as it was. Each card opens
	// the sermon on Subsplash; a sermon with no picture gets a drawn panel (no "picture to come").
	// The next live stream, when Subsplash lists one, sits above the cards. DESIGN.md "Latest
	// sermons block".
	import type { SermonsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { SERMONS_MAX, type SubsplashLive } from '#lib/subsplash.js';
	import InlineText from './InlineText.svelte';

	let { block, feed }: { block: SermonsBlock; feed: SubsplashLive } = $props();
	const headId = $derived(`${block.id}-h`);
	const shown = $derived(
		feed.sermons.slice(0, Math.max(1, Math.min(SERMONS_MAX, block.count ?? 3)))
	);

	// A sermon's day is a calendar date: read it as noon UTC so no time zone moves it.
	const dayWords = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			timeZone: 'UTC',
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		});
	const liveWords = (iso: string) =>
		new Date(iso).toLocaleString('en-US', {
			timeZone: CHURCH_TZ,
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
</script>

<section class="sermons" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>
	{#if feed.next}
		<p class="next">
			<span class="next-label"><Icon name="calendar" size={16} />Next live stream</span>
			<span class="next-when">
				{feed.next.title},
				<time datetime={feed.next.startsAt}>{liveWords(feed.next.startsAt)}</time>
			</span>
		</p>
	{/if}
	{#if shown.length}
		<ul class="cards" role="list">
			{#each shown as s (s.id)}
				<li>
					<a class="card" href={s.href}>
						<span class="pic">
							{#if s.thumb}
								<img src={s.thumb} alt="" loading="lazy" decoding="async" />
							{:else}
								<span class="panel" aria-hidden="true"><Icon name="play" size={28} /></span>
							{/if}
						</span>
						<span class="words">
							<time class="date" datetime={s.date}>{dayWords(s.date)}</time>
							<span class="title">{s.title}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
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
	.next {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		max-width: 34em;
	}
	.next-label {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	.next-when {
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--pub-grid-gap);
		grid-template-columns: 1fr;
	}
	@media (min-width: 640px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.cards li {
		min-width: 0;
	}
	/* The picture sits inset in the card, so nothing in it touches the card's edge. */
	.card {
		display: grid;
		align-content: start;
		gap: var(--s-3);
		height: 100%;
		padding: var(--s-3);
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--pub-paper);
		box-shadow: var(--ring);
		color: var(--pub-ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.card:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--pub-accent);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.card:hover {
			transform: translateY(-2px);
		}
	}
	.card:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pic {
		display: block;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--pub-stage);
	}
	.pic img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.panel {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--pub-quiet-on-stage);
	}
	.words {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		padding: 0 var(--s-1) var(--s-1);
	}
	.date {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	.title {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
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
