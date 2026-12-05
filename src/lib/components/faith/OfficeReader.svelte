<script lang="ts">
	// The Daily Office, full screen (DESIGN.md "Prayer reader"): one office at a time over the
	// frame, set like a well-made prayer book in Geist. The words are the 1979 Book of Common
	// Prayer (Rite Two, public domain) and the lessons the NIV; `officePart` sorts each line into
	// rubric, speaker, verse and the rest at render time and never changes a word. The office opens
	// under a band in the season's tint, washed by its hour (Compline darker and warmer). From
	// 1024px its parts sit in a rail beside the column, and from 1280px a quiet "Today" column on
	// the right lists what is appointed (facts from the day's data, never new words). Close returns
	// to home.
	import { Button, IconButton } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import LiturgyText from '#lib/components/faith/LiturgyText.svelte';
	import ReadingRail from '#lib/components/faith/ReadingRail.svelte';
	import { landmarks, liturgyBlocks, officePart, plainBlocks } from '#lib/faith/liturgy.js';
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';
	import type { PageData } from '../../../routes/(team)/my/office/$types';

	let { data }: { data: PageData } = $props();

	// Tab words on a narrow phone, and the hour each office is offered (officeAt in select.ts).
	const SHORT: Record<string, string> = {
		morning: 'Morning',
		noonday: 'Noon',
		evening: 'Evening',
		compline: 'Night'
	};
	const HOUR: Record<string, string> = {
		morning: 'Morning, from 5 a.m.',
		noonday: 'Midday, noon to 4 p.m.',
		evening: 'Evening, 4 to 9 p.m.',
		compline: 'Night, before sleep'
	};

	const r = $derived(data.reading);
	const season = $derived(r ? (r.season as Season) : null);
	const seasonWord = $derived(season ? SEASON_NAME[season] : '');
	const officeName = $derived(data.offices.find((o) => o.id === data.id)?.name ?? '');
	const parts = $derived(
		(r?.office.parts ?? []).map((p, i) => ({
			prefix: `p${i}-`,
			blocks: officePart(p.heading, p.text)
		}))
	);
	const psalms = $derived(
		(r?.psalms ?? []).map((p) => ({ ...p, blocks: liturgyBlocks(p.text, { psalm: true }) }))
	);
	// What is appointed today, read from the blocks and the day's data: psalm numbers and lessons.
	const appointed = $derived([
		...new Set([
			...parts.flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'psalm' ? [String(b.n)] : []))),
			...psalms.map((p) => String(p.n))
		])
	]);
	const rail = $derived(
		r
			? [
					{ id: 'office-top', label: r.name, major: true },
					...parts.flatMap((p) => landmarks(p.blocks, p.prefix)),
					...(psalms.length
						? [
								{ id: 'office-psalms', label: 'The psalms', major: true },
								...psalms.map((p) => ({ id: `ps-psalm-${p.n}`, label: `Psalm ${p.n}` }))
							]
						: []),
					...(r.lessons.length
						? [{ id: 'office-lessons', label: 'The lessons', major: true }]
						: []),
					...(r.collect ? [{ id: 'office-collect', label: 'The collect', major: true }] : [])
				]
			: []
	);
	let scroller = $state<HTMLElement | null>(null);
</script>

<div
	class="office"
	role="region"
	aria-label="Daily Office"
	data-season={season ? SEASON_LOOK[season] : undefined}
	data-hour={data.id}
>
	<header class="bar">
		<nav aria-label="Offices">
			{#each data.offices as o (o.id)}
				<a href="?office={o.id}" aria-current={o.id === data.id ? 'page' : undefined}>
					<span class="long">{o.name}</span><span class="short">{SHORT[o.id] ?? o.name}</span>
				</a>
			{/each}
		</nav>
		<span class="close-wide"><Button href="/my" variant="secondary" size="sm">Close</Button></span>
		<span class="close-narrow"><IconButton href="/my" icon="close" label="Close" /></span>
	</header>

	<div class="body" bind:this={scroller}>
		{#key data.id}
			<div class="page">
				<header class="hour-band" id="office-top">
					<div class="band-in">
						<p class="eyebrow">
							<span class="mark" aria-hidden="true"></span>
							<span>Daily Office</span>
							{#if seasonWord}<span class="dot" aria-hidden="true">·</span>
								<span class="season">{seasonWord}</span>{/if}
						</p>
						<h1>{r ? r.name : officeName}</h1>
						<p class="meta">
							<span>{HOUR[data.id] ?? ''}</span>
							{#if r?.label && r.label !== seasonWord}<span class="dot" aria-hidden="true">·</span>
								<span>{r.label}</span>{/if}
						</p>
					</div>
				</header>

				<div class="layout">
					{#if r && rail.length > 2}
						<aside class="side">
							<ReadingRail items={rail} label="In this office" root={scroller} />
						</aside>
					{/if}
					<article class="sheet">
						{#if r}
							{#each parts as p, i (i)}
								<section class="part">
									<LiturgyText blocks={p.blocks} prefix={p.prefix} />
								</section>
							{/each}

							{#if psalms.length}
								<section class="movement" id="office-psalms" aria-labelledby="h-psalms">
									<h2 id="h-psalms" class="movement-head">The psalms</h2>
									{#each psalms as p (p.n)}
										<LiturgyText
											blocks={p.blocks}
											prefix="ps-"
											psalm={{ n: p.n, incipit: p.title }}
										/>
									{/each}
									<p class="src">The Psalter of the Book of Common Prayer, 1979.</p>
								</section>
							{/if}
							{#if r.lessons.length}
								<section class="movement" id="office-lessons" aria-labelledby="h-lessons">
									<h2 id="h-lessons" class="movement-head">The lessons</h2>
									<Passages passages={r.lessons} read />
								</section>
							{/if}
							{#if r.collect}
								<section class="movement" id="office-collect" aria-labelledby="h-collect">
									<h2 id="h-collect" class="movement-head">The collect of the week</h2>
									{#if r.collect.title}<p class="collect-title">{r.collect.title}</p>{/if}
									<LiturgyText blocks={plainBlocks(r.collect.text)} />
								</section>
							{/if}
							<footer class="colophon">
								<span class="rule" aria-hidden="true"></span>
								<p>From the Book of Common Prayer (1979), Rite Two.</p>
							</footer>
						{:else}
							<p class="empty">This office has not been added to the hub yet.</p>
						{/if}
					</article>
					{#if r}
						<aside class="today" aria-label="Today">
							<p class="today-head">Today</p>
							<dl>
								{#if seasonWord}
									<div>
										<dt>Season</dt>
										<dd><span class="swatch" aria-hidden="true"></span>{seasonWord}</dd>
									</div>
								{/if}
								{#if r.label && r.label !== seasonWord}
									<div>
										<dt>The day</dt>
										<dd>{r.label}</dd>
									</div>
								{/if}
								<div>
									<dt>The hour</dt>
									<dd>{HOUR[data.id] ?? officeName}</dd>
								</div>
								{#if appointed.length}
									<div>
										<dt>{appointed.length === 1 ? 'Psalm' : 'Psalms'}</dt>
										<dd>{appointed.join(', ')}</dd>
									</div>
								{/if}
								{#if r.lessons.length}
									<div>
										<dt>{r.lessons.length === 1 ? 'Lesson' : 'Lessons'}</dt>
										<dd>
											{#each r.lessons as l, i (i)}<span class="ref">{l.ref}</span>{/each}
										</dd>
									</div>
								{/if}
								{#if r.collect?.title}
									<div>
										<dt>Collect</dt>
										<dd><a href="#office-collect">{r.collect.title}</a></dd>
									</div>
								{/if}
							</dl>
						</aside>
					{/if}
				</div>
			</div>
		{/key}
	</div>
</div>

<style>
	.office {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		background: var(--bg);
		color: var(--ink);
	}

	/* The bar: the four offices as quiet tabs, Close at the end. */
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
		background: var(--bg);
	}
	nav {
		display: flex;
		gap: 0 var(--s-1);
		min-width: 0;
	}
	nav a {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		white-space: nowrap;
		text-decoration: none;
		transition: color var(--dur-1) var(--ease-out);
	}
	nav a::after {
		content: '';
		position: absolute;
		inset-inline: var(--s-2);
		bottom: var(--s-1);
		border-bottom: 2px solid var(--season-mark); /* raw-ok: the marker's width */
		transform: scaleX(0);
		transition: transform var(--dur-2) var(--ease-out);
	}
	nav a:hover {
		color: var(--ink);
	}
	nav a[aria-current='page'] {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	nav a[aria-current='page']::after {
		transform: scaleX(1);
	}
	.short,
	.close-narrow {
		display: none;
	}
	@media (pointer: coarse) {
		nav a {
			min-height: 44px;
		}
	}
	/* Phones: one row of short names (Morning, Noon, Evening, Night) and an icon Close. */
	@media (max-width: 639.98px) {
		.bar {
			padding-inline: var(--s-2);
		}
		nav {
			gap: 0;
		}
		.long,
		.close-wide {
			display: none;
		}
		.short,
		.close-narrow {
			display: inline;
		}
	}
	@media (max-width: 479.98px) {
		nav a {
			padding-inline: var(--s-1);
		}
		nav a::after {
			inset-inline: var(--s-1);
		}
	}

	.body {
		overflow-y: auto;
		scroll-behavior: smooth;
		overscroll-behavior: contain;
	}
	.page {
		animation: reader-in var(--dur-3) var(--ease-out) both;
	}

	/* The band: the season's tint washed by the hour, full width, fading into the page. */
	.hour-band {
		padding: var(--s-12) var(--s-5) var(--s-10);
		background: linear-gradient(to bottom, transparent 55%, var(--bg)), var(--reader-band);
		scroll-margin-top: 0;
	}
	.band-in {
		width: min(100%, var(--measure-read));
		margin-inline: auto;
	}
	@media (min-width: 720px) {
		.hour-band {
			padding-block: var(--s-16) var(--s-12);
		}
		.band-in {
			width: min(100%, calc(var(--measure-read) + var(--read-gutter)));
			padding-inline-start: var(--read-gutter);
		}
	}
	@media (min-width: 1024px) {
		.hour-band {
			padding-inline: var(--s-8);
		}
		/* the same columns as the page below, so the title sits over the text */
		.band-in {
			display: grid;
			grid-template-columns:
				minmax(var(--read-rail), 1fr) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				minmax(0, 1fr);
			column-gap: var(--s-10);
			width: auto;
			padding-inline-start: 0;
		}
		.band-in > * {
			grid-column: 2;
			padding-inline-start: var(--read-gutter);
		}
	}
	@media (min-width: 1280px) {
		.hour-band {
			padding-block: calc(var(--s-16) + var(--s-8)) var(--s-16);
		}
		.band-in {
			grid-template-columns:
				var(--read-rail) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				var(--read-rail);
			justify-content: center;
		}
	}
	.eyebrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0 0 var(--s-4);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.mark {
		width: var(--s-6);
		border-top: 2px solid var(--season-mark); /* raw-ok: a hairline rule, no width token */
	}
	.season {
		color: var(--season-ink);
	}
	.dot {
		color: var(--ink3);
	}
	h1 {
		margin: 0;
		font-size: var(--t-prayer-title);
		font-weight: var(--w-regular);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		text-wrap: balance;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		margin: var(--s-4) 0 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}

	/* The page: a centred reading column; the rail on the left from 1024px, Today on the right
	   from 1280px. */
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding: var(--s-4) var(--s-5) var(--s-16);
	}
	.side,
	.today {
		display: none;
	}
	.sheet {
		justify-self: center;
		width: min(100%, var(--measure-read));
		min-width: 0;
	}
	@media (min-width: 720px) {
		.sheet {
			width: min(100%, calc(var(--measure-read) + var(--read-gutter)));
		}
	}
	@media (min-width: 1024px) {
		.layout {
			grid-template-columns:
				minmax(var(--read-rail), 1fr) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				minmax(0, 1fr);
			column-gap: var(--s-10);
			padding-inline: var(--s-8);
		}
		.side {
			display: block;
			grid-column: 1;
			grid-row: 1;
			justify-self: end;
			align-self: start;
			position: sticky;
			top: var(--s-8);
			width: var(--read-rail);
			max-height: calc(100dvh - var(--s-16) - var(--s-8));
			overflow-y: auto;
		}
		.sheet {
			grid-column: 2;
			grid-row: 1;
			width: 100%;
		}
	}
	@media (min-width: 1280px) {
		.layout {
			grid-template-columns:
				var(--read-rail) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				var(--read-rail);
			justify-content: center;
		}
		.today {
			display: block;
			grid-column: 3;
			grid-row: 1;
			align-self: start;
			position: sticky;
			top: var(--s-8);
		}
	}

	/* Today: what is appointed, as a quiet list. */
	.today-head {
		margin: 0 0 var(--s-3);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	dl {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: var(--s-1) 0 0;
		color: var(--ink);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.swatch {
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--season-mark);
	}
	.ref + .ref::before {
		content: '·';
		margin-inline-end: var(--s-2);
		color: var(--ink3);
	}
	dd a {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--season-mark);
		text-underline-offset: 3px; /* raw-ok: underline offset, no token */
	}

	/* Parts follow each other with air; the psalms, lessons and collect open under a ruled head. */
	.part + .part {
		margin-top: var(--s-8);
	}
	.movement {
		margin-top: var(--s-16);
		scroll-margin-top: var(--s-6);
	}
	.movement-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0 0 var(--s-6);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		line-height: var(--lh-snug);
		text-transform: uppercase;
	}
	.movement-head::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--season-mark);
	}
	.collect-title {
		margin: 0 0 var(--s-4);
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		text-wrap: balance;
	}
	@media (min-width: 720px) {
		.movement-head,
		.collect-title,
		.src,
		.movement > :global(.passages) {
			margin-inline-start: var(--read-gutter);
		}
	}
	.src {
		margin: var(--s-8) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.empty {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-prayer);
		line-height: var(--lh-prayer);
	}

	/* The colophon: a short rule in the season's colour and the source, centred. */
	.colophon {
		display: grid;
		justify-items: center;
		gap: var(--s-3);
		margin-top: var(--s-16);
		color: var(--ink2);
		font-size: var(--t-sm);
		text-align: center;
	}
	@media (min-width: 720px) {
		.colophon {
			padding-inline-start: var(--read-gutter);
		}
	}
	.colophon p {
		margin: 0;
	}
	.rule {
		width: var(--s-10);
		border-top: 2px solid var(--season-mark); /* raw-ok: a hairline rule, no width token */
	}

	@keyframes reader-in {
		from {
			opacity: 0;
			transform: translateY(var(--s-2));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.body {
			scroll-behavior: auto;
		}
		.page {
			animation-name: reader-fade;
		}
		nav a,
		nav a::after {
			transition: none;
		}
	}
	@keyframes reader-fade {
		from {
			opacity: 0;
		}
	}
</style>
