<script lang="ts">
	// Today's reading in full (DESIGN.md "Prayer reader"). Everything here is public domain, picked
	// by the date and the same for everyone; Scripture is the NIV through API.Bible. Each piece is a
	// reading card under a small ruled eyebrow in the season's colour, set at the long-reading
	// size on one measure, under a band on the identity colour of the office the church clock is in
	// (its smaller drawn scene, the Advent variant in Advent) that names the day; the prayer sits on
	// that colour too. A "Today" note and an "On this page" rail sit beside it from 1280px. Words are drawn as
	// written (`plainBlocks` keeps every line). Opt-ins are plain switches with no streak and no
	// count: nothing records that anyone read anything.
	import { enhance } from '$app/forms';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import LiturgyText from '#lib/components/faith/LiturgyText.svelte';
	import ReadingRail from '#lib/components/faith/ReadingRail.svelte';
	import OfficeScene, { sceneKey } from '#lib/components/faith/OfficeScene.svelte';
	import { plainBlocks } from '#lib/faith/liturgy.js';
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';
	import type { PageData } from '../../../routes/(team)/my/faith/$types';

	let { data }: { data: PageData } = $props();
	const f = $derived(data.faith);
	const season = $derived(f.year.season as Season);
	const seasonWord = $derived(SEASON_NAME[season] ?? '');
	const scene = $derived(sceneKey(f.hour, SEASON_LOOK[season]));
	const dateWords = $derived(
		new Date(`${f.today}T12:00:00Z`).toLocaleDateString('en-US', {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			timeZone: 'UTC'
		})
	);
	const devotions = $derived(
		[
			{ s: f.devotional.morning, n: 'Morning', id: 'morning' },
			{ s: f.devotional.evening, n: 'Evening', id: 'evening' }
		].filter((d) => d.s)
	);
	const rail = $derived([
		...(f.prayer ? [{ id: 'prayer', label: 'Prayer' }] : []),
		...devotions.map((d) => ({ id: d.id, label: `${d.n} with Spurgeon` })),
		...(f.sunday ? [{ id: 'sunday', label: 'This Sunday’s readings' }] : []),
		...(f.plan ? [{ id: 'plan', label: 'M’Cheyne’s plan' }] : []),
		...(f.catechism ? [{ id: 'catechism', label: 'Shorter Catechism' }] : []),
		...(f.heidelberg ? [{ id: 'heidelberg', label: 'Heidelberg Catechism' }] : []),
		...(f.creed ? [{ id: 'creed', label: 'Creed of the month' }] : []),
		{ id: 'choices', label: 'Your choices' }
	]);
	const switches = $derived([
		{
			key: 'mcheyne',
			on: f.prefs.mcheyne,
			name: 'M’Cheyne reading plan',
			text: 'Four chapters for each day, through the Bible in a year. Read what you can; there is no tally.'
		},
		{
			key: 'heidelberg',
			on: f.prefs.heidelberg,
			name: 'Heidelberg Catechism',
			text: 'The week’s Lord’s Day beside the Shorter Catechism.'
		},
		{
			key: 'office',
			on: f.prefs.office,
			name: 'Daily Office',
			text: 'Morning, Noonday, Evening or Compline Prayer offered for the time of day, never as a reminder.'
		}
	]);
</script>

<div class="page-wrap faith" data-season={SEASON_LOOK[season]} data-scene={scene}>
	<PageHeader title="Today’s reading" back={{ href: '/my', label: 'Home' }} />
	<header class="hour-band">
		<OfficeScene {scene} small />
		<div class="band-words">
			<p class="season-line">
				<span class="mark" aria-hidden="true"></span>
				<span>{dateWords}</span>
			</p>
			<p class="day">{f.year.label}</p>
			{#if seasonWord && seasonWord !== f.year.label}
				<p class="date"><span class="chip-swatch" aria-hidden="true"></span>{seasonWord}</p>
			{/if}
		</div>
	</header>

	<div class="reading">
		<div class="column">
			{#if f.prayer}
				<section class="piece panel" id="prayer" aria-labelledby="h-prayer">
					<h2 class="eyebrow" id="h-prayer">
						{f.prayer.from === 'collect' ? 'Prayer for the week' : 'Prayer for the crew'}
					</h2>
					<LiturgyText blocks={plainBlocks(f.prayer.text)} flush />
					<p class="src">
						{f.prayer.from === 'collect'
							? f.prayer.title
							: `${f.prayer.title}, from Matthew Henry’s A Method for Prayer`}
					</p>
				</section>
			{/if}

			{#each devotions as d (d.id)}
				{#if d.s}
					<section class="piece card" id={d.id} aria-labelledby="h-{d.id}">
						<h2 class="eyebrow" id="h-{d.id}">{d.n} with Spurgeon</h2>
						{#if d.s.ref}<p class="ref">{d.s.ref}</p>{/if}
						<LiturgyText blocks={plainBlocks(d.s.text)} flush />
						<p class="src">From Morning and Evening by C. H. Spurgeon.</p>
					</section>
				{/if}
			{/each}

			{#if f.sunday}
				<section class="piece card" id="sunday" aria-labelledby="h-sunday">
					<h2 class="eyebrow" id="h-sunday">This Sunday’s readings</h2>
					<Passages passages={f.sunday.passages} read />
				</section>
			{/if}
			{#if f.plan}
				<section class="piece card" id="plan" aria-labelledby="h-plan">
					<h2 class="eyebrow" id="h-plan">Reading together, M’Cheyne’s plan</h2>
					<Passages passages={f.plan} read />
				</section>
			{/if}

			{#if f.catechism}
				<section class="piece card" id="catechism" aria-labelledby="h-catechism">
					<h2 class="eyebrow" id="h-catechism">Shorter Catechism</h2>
					<div class="qa">
						<p class="qn">Question {f.catechism.n}</p>
						<p class="q">{f.catechism.q}</p>
						<LiturgyText blocks={plainBlocks(f.catechism.a)} flush />
					</div>
					{#if f.catechism.proofs.length}
						<h3 class="sub">Where it comes from</h3>
						<Passages passages={f.catechism.proofs} />
					{/if}
					<p class="src">The Westminster Shorter Catechism.</p>
				</section>
			{/if}

			{#if f.heidelberg}
				<section class="piece card" id="heidelberg" aria-labelledby="h-heidelberg">
					<h2 class="eyebrow" id="h-heidelberg">
						Heidelberg Catechism, Lord’s Day {f.heidelberg.day}
					</h2>
					{#if f.heidelberg.title}<p class="ref">{f.heidelberg.title}</p>{/if}
					{#each f.heidelberg.qa as item (item.n)}
						<div class="qa">
							<p class="qn">Question {item.n}</p>
							<p class="q">{item.q}</p>
							<LiturgyText blocks={plainBlocks(item.a)} flush />
						</div>
					{/each}
					<p class="src">Philip Schaff’s translation.</p>
				</section>
			{/if}

			{#if f.creed}
				<section class="piece card" id="creed" aria-labelledby="h-creed">
					<h2 class="eyebrow" id="h-creed">Creed of the month</h2>
					<p class="title">{f.creed.name}</p>
					<LiturgyText blocks={plainBlocks(f.creed.text)} flush />
				</section>
			{/if}

			<section class="piece choices" id="choices">
				<Card sem="faith" title="Your choices" pad="md">
					<ul class="switches">
						{#each switches as s (s.key)}
							<li>
								<div class="what">
									<h3>{s.name}</h3>
									<p>{s.text}</p>
								</div>
								<form
									method="POST"
									action="?/pref"
									use:enhance={() =>
										async ({ update }) =>
											update({ reset: false })}
								>
									<input type="hidden" name="key" value={s.key} />
									<input type="hidden" name="on" value={s.on ? '0' : '1'} />
									<Button type="submit" variant={s.on ? 'secondary' : 'primary'} size="sm">
										{s.on ? 'Turn off' : 'Turn on'}
									</Button>
								</form>
							</li>
						{/each}
					</ul>
					{#if f.office}
						<p class="foot">
							<a href="/my/office?office={f.office.id}">Pray {f.office.name} now</a>
						</p>
					{/if}
				</Card>
			</section>
		</div>

		<aside class="side">
			<div class="today">
				<p class="today-head">Today</p>
				<p class="today-day">
					<span class="swatch" aria-hidden="true"></span>{seasonWord || 'The church year'}
				</p>
				{#if f.year.label !== seasonWord}<p class="today-line">{f.year.label}</p>{/if}
				<p class="today-line">{dateWords}</p>
				{#if f.office}
					<a class="today-link" href="/my/office?office={f.office.id}">Pray {f.office.name}</a>
				{/if}
			</div>
			{#if rail.length > 2}
				<ReadingRail items={rail} label="On this page" />
			{/if}
		</aside>
	</div>
</div>

<style>
	.faith {
		min-width: 0;
	}
	/* The band: the clock's office scene over its identity colour, naming the day large and light. */
	.hour-band {
		margin: 0 0 var(--s-6);
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--office-bg, var(--sf2));
		color: var(--office-ink);
	}
	.band-words {
		padding: var(--s-2) var(--s-5) var(--s-8);
	}
	@media (min-width: 720px) {
		.band-words {
			padding: var(--s-4) var(--s-10) var(--s-10);
		}
	}
	/* From 1024px the band is one row: the day's words beside the scene, half the height it
	   was stacked, so the first reading starts above the fold. */
	@media (min-width: 1024px) {
		.hour-band {
			display: grid;
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			align-items: stretch;
		}
		.hour-band :global(.scene.small) {
			order: 2;
			height: 100%;
			min-height: 11rem;
		}
		.band-words {
			align-self: center;
			padding: var(--s-8) var(--s-10);
		}
	}
	.day {
		margin: var(--s-3) 0 0;
		font-size: var(--t-prayer-title);
		font-weight: var(--w-regular);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		text-wrap: balance;
	}
	.date {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-3) 0 0;
		color: var(--office-ink2);
		font-size: var(--t-base);
	}
	.chip-swatch {
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--season-mark) 45%, var(--office-ink));
	}
	.season-line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--office-ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.mark {
		width: var(--s-6);
		border-top: 2px solid var(--office-ink2); /* raw-ok: a hairline rule, no width token */
	}

	/* One reading measure; from 1280px an "On this page" rail sits beside it. */
	.reading {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	.column {
		display: grid;
		gap: var(--s-8);
		width: min(100%, var(--measure-read));
		min-width: 0;
	}
	.side {
		display: none;
	}
	@media (min-width: 1280px) {
		.reading {
			grid-template-columns: minmax(0, var(--measure-read)) minmax(var(--read-rail), 18rem);
			column-gap: var(--s-12);
		}
		.column {
			width: 100%;
		}
		.side {
			display: block;
			position: sticky;
			top: calc(var(--rail-top) + var(--s-6));
			align-self: start;
		}
	}
	.today {
		margin-bottom: var(--s-8);
		padding-bottom: var(--s-6);
		border-bottom: 1px solid var(--ln);
	}
	.today-head {
		margin: 0 0 var(--s-3);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.today-day {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.swatch {
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--season-mark);
	}
	.today-line {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.today-link {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		margin-top: var(--s-2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-decoration-color: var(--season-mark);
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
	}

	/* A reading section: a ruled eyebrow in the season's colour over words at the reading size. */
	.piece {
		min-width: 0;
		scroll-margin-top: calc(var(--rail-top) + var(--s-6));
	}
	/* Readings in rounded cards; the prayer on the identity colour, its words keeping their own
	   colours through the local --ink. */
	.card,
	.panel {
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-xl);
	}
	.card {
		border: 1px solid var(--ln);
		background: var(--sf);
	}
	.panel {
		--ink: var(--office-ink);
		--ink2: var(--office-ink2);
		--ink3: var(--office-ink2);
		--season-ink: var(--office-ink2);
		--season-mark: var(--office-ink2);
		--ln: var(--office-ink2);
		background: var(--office-bg, var(--sf2));
		color: var(--office-ink);
	}
	@media (min-width: 720px) {
		.card,
		.panel {
			padding: var(--s-8);
		}
	}
	.eyebrow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0 0 var(--s-4);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		line-height: var(--lh-snug);
		text-transform: uppercase;
	}
	.eyebrow::after {
		content: '';
		flex: 1;
		min-width: var(--s-6);
		border-top: 1px solid var(--ln);
	}
	.ref,
	.qn {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-caps);
	}
	.title,
	.q {
		margin: 0 0 var(--s-3);
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.qa + .qa {
		margin-top: var(--s-8);
	}
	.src {
		margin: var(--s-4) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sub {
		margin: var(--s-6) 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}

	.switches {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.switches li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.what {
		flex: 1 1 16rem;
		min-width: 0;
	}
	.what h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.what p {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.foot {
		margin: var(--s-4) 0 0;
		font-size: var(--t-sm);
	}
	.foot a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-decoration-color: var(--season-mark);
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
	}
	@media (pointer: coarse) {
		.foot a {
			min-height: 44px;
		}
	}
</style>
