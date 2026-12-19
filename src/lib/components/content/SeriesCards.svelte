<script lang="ts">
	// What we are preaching and when, read only (DESIGN.md "Sunday prep"): the series running now
	// as the page's lead (its artwork once it is done, who preaches, and every Sunday of the run
	// as a strip: the ones behind us ticked, this week's named in words), then what is coming up
	// as cards that fill the width, each saying how soon it starts. Leaders edit it from the
	// header's "Manage series". A step's place is always a word or a tick beside the tint, never colour alone.
	import {
		Card,
		EmptyState,
		PageHeader,
		SectionHeader,
		StatusChip
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { dayWords, sundaysOf } from '#lib/prep.js';
	import type { SeriesCardsData } from '#lib/prep.js';

	let { data, manage = false }: { data: SeriesCardsData; manage?: boolean } = $props();
	type S = SeriesCardsData['series'][number];

	const DAY = 86_400_000;
	const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
	const short = (iso: string) =>
		new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(
			new Date(`${iso}T00:00:00Z`)
		);
	/** The Sundays of a run, each behind us, this week's (the first on or after today) or ahead. */
	function strip(s: S) {
		const days = sundaysOf(s);
		const next = days.findIndex((d) => d >= data.today);
		const now = next < 0 ? days.length - 1 : next;
		return days.map((d, i) => ({
			date: d,
			state: i < now ? ('done' as const) : i === now ? ('now' as const) : ('ahead' as const)
		}));
	}
	const sundays = (n: number) => `${n} ${n === 1 ? 'Sunday' : 'Sundays'}`;
	/** "Starts this Sunday", "Starts in 3 weeks": how far off a coming series is, in words. */
	function starts(s: S): string {
		const days = (at(s.firstSunday) - at(data.today)) / DAY;
		return days <= 7 ? 'Starts this Sunday' : `Starts in ${Math.round(days / 7)} weeks`;
	}
	const span = (s: S) =>
		s.firstSunday === s.lastSunday
			? dayWords(s.firstSunday)
			: `${dayWords(s.firstSunday)} to ${dayWords(s.lastSunday)}`;
	const now = $derived(data.series.filter((s) => s.state === 'now'));
	const ahead = $derived(data.series.filter((s) => s.state !== 'now'));
</script>

<svelte:head><title>Series · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Series"
		menu={[
			...(manage ? [{ label: 'Manage series', icon: 'edit' as const, href: '?view=manage' }] : []),
			...(data.loop
				? [{ label: 'Play the loop slides', icon: 'slides' as const, href: '/loop' }]
				: [])
		]}
	/>

	{#if data.series.length}
		{#each now as s (s.id)}
			{@const run = strip(s)}
			{@const n = run.findIndex((d) => d.state === 'now') + 1}
			<Card as="article" pad="lg">
				<div class="lead" class:noart={!s.art}>
					{#if s.art}
						<img
							class="art"
							src={s.art.src}
							alt={s.art.alt}
							width={s.art.width}
							height={s.art.height}
						/>
					{/if}
					<div class="words">
						<StatusChip label="On now" tone="info" icon="calendar" />
						<h2>{s.title}</h2>
						<p class="line">
							<span>Sunday {n} of {run.length}</span>
							<span>{s.preachers ? `Preaching: ${s.preachers}` : 'Preachers not set yet'}</span>
							{#if s.artLine}<span>{s.artLine}</span>{/if}
						</p>
						<ol class="run" aria-label="The Sundays of this series">
							{#each run as d, i (d.date)}
								<li class={d.state} aria-current={d.state === 'now' ? 'step' : undefined}>
									<span class="num">
										{#if d.state === 'done'}<Icon name="check" size={14} />{:else}{i + 1}{/if}
									</span>
									<span class="day">{short(d.date)}</span>
									<span class="word">
										{d.state === 'done' ? 'Done' : d.state === 'now' ? 'This week' : 'To come'}
									</span>
								</li>
							{/each}
						</ol>
					</div>
				</div>
			</Card>
		{/each}

		{#if ahead.length}
			<section class="next">
				<SectionHeader title="Coming up" count={ahead.length} />
				<ul class="cards">
					{#each ahead as s (s.id)}
						<li class="card">
							{#if s.art}
								<span class="thumb"><img src={s.art.src} alt="" loading="lazy" /></span>
							{/if}
							<span class="rt">
								<span class="when">{starts(s)}</span>
								<strong>{s.title}</strong>
								<span class="meta">{span(s)} · {sundays(sundaysOf(s).length)}</span>
								<span class="meta">
									{s.preachers ? `Preaching: ${s.preachers}` : 'Preachers not set yet'}
								</span>
								{#if s.artLine}<span class="meta">{s.artLine}</span>{/if}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<EmptyState variant="end" title="Nothing after this series is set yet." />
		{/if}
	{:else}
		<div class="empty">
			<EmptyState kind="nobody" title="No series set yet" icon="calendar">
				When the leaders add the next series it shows here, with its Sundays and who preaches.
			</EmptyState>
		</div>
	{/if}
</div>

<style>
	.page-col {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	.empty {
		display: grid;
		place-items: center;
		min-height: 50dvh;
	}
	/* The series on now: artwork beside its words from 720px, above them on a phone. */
	.lead {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: var(--s-5) var(--s-6);
		align-items: center;
	}
	.lead.noart {
		grid-template-columns: minmax(0, 1fr);
	}
	.art {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
	}
	.words {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: var(--lh-head);
		overflow-wrap: break-word;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		margin: 0;
		color: var(--ink2);
	}
	.line span:first-child {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	/* Every Sunday of the run, in order. Each step says its place in a word; the tint only
	   repeats it. A long run wraps to a second line instead of squeezing. */
	.run {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: var(--s-2);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.run li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0 var(--s-2);
		align-items: center;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.num {
		grid-row: span 2;
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.day {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.word {
		font-size: var(--t-xs);
		white-space: nowrap;
	}
	.run .now {
		background: var(--skybg);
		box-shadow: var(--ring-acc);
		color: var(--ink);
	}
	.run .now .word {
		font-weight: var(--w-bold);
	}
	.next {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	/* Coming up: one card a series, as many across as fit. */
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: clip;
	}
	.thumb {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		background: var(--sf2);
		overflow: hidden;
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.rt {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
		padding: var(--s-4) var(--card-pad, var(--s-4));
	}
	.rt strong {
		font-size: var(--t-lg);
		line-height: var(--lh-head);
		overflow-wrap: break-word;
	}
	.when {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (max-width: 719.98px) {
		.lead {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
