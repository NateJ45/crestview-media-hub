<script lang="ts">
	// What we are preaching and when, read only: the series running now as the page's lead (its
	// artwork once it is done, which Sunday of the run we are on, who preaches), then what is
	// coming up as one list in date order. Leaders edit it under Sunday prep.
	import { Card, EmptyState, PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { dayWords } from '#lib/prep.js';
	import type { SeriesCardsData } from '#lib/prep.js';

	let { data }: { data: SeriesCardsData } = $props();
	type S = SeriesCardsData['series'][number];

	const DAY = 86_400_000;
	const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
	const weeks = (s: S) => Math.round((at(s.lastSunday) - at(s.firstSunday)) / (7 * DAY)) + 1;
	/** "Sunday 3 of 5" for the series running now (the Sunday on or after today). */
	function place(s: S): string {
		const n = weeks(s);
		const done = Math.ceil((at(data.today) - at(s.firstSunday)) / (7 * DAY));
		return `Sunday ${Math.min(n, Math.max(1, done + 1))} of ${n}`;
	}
	const span = (s: S) =>
		s.firstSunday === s.lastSunday
			? dayWords(s.firstSunday)
			: `${dayWords(s.firstSunday)} to ${dayWords(s.lastSunday)}`;
	const now = $derived(data.series.filter((s) => s.state === 'now'));
	const ahead = $derived(data.series.filter((s) => s.state !== 'now'));
</script>

<svelte:head><title>Series · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="Series" lede="What we are preaching and when." />

	{#if data.series.length}
		{#each now as s (s.id)}
			<Card as="article" tone="sky" pad="lg">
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
						<dl class="facts">
							<div>
								<dt>This week</dt>
								<dd>{place(s)}</dd>
							</div>
							<div>
								<dt>Runs</dt>
								<dd>{span(s)}</dd>
							</div>
							<div>
								<dt>Preaching</dt>
								<dd>{s.preachers || 'Not set yet'}</dd>
							</div>
						</dl>
					</div>
				</div>
			</Card>
		{/each}

		{#if ahead.length}
			<Card title="Coming up" figure={ahead.length} pad="flush">
				<ul class="list">
					{#each ahead as s (s.id)}
						<li class="row">
							<span class="thumb">
								{#if s.art}
									<img src={s.art.src} alt="" loading="lazy" />
								{:else}
									<Icon name="calendar" size={20} />
								{/if}
							</span>
							<span class="rt">
								<strong>{s.title}</strong>
								<span class="meta">
									{span(s)} · {weeks(s)}
									{weeks(s) === 1 ? 'Sunday' : 'Sundays'}
								</span>
							</span>
							<span class="who">
								{s.preachers ? `Preaching: ${s.preachers}` : 'Preachers not set yet'}
							</span>
						</li>
					{/each}
				</ul>
			</Card>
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
	/* The series on now: artwork beside its facts from 720px, above them on a phone. */
	.lead {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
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
		max-height: 20rem;
		object-fit: cover;
		border-radius: var(--r-sm);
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
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--s-3) var(--s-6);
		width: 100%;
		margin: 0;
	}
	.facts dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.facts dd {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--s-2) var(--s-4);
		align-items: center;
		min-height: 56px;
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.thumb {
		display: grid;
		place-items: center;
		width: 5rem;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink3);
		overflow: hidden;
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.rt {
		display: grid;
		min-width: 0;
	}
	.meta,
	.who {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (max-width: 719.98px) {
		.lead {
			grid-template-columns: minmax(0, 1fr);
		}
		.row {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.who {
			grid-column: 2;
		}
	}
</style>
