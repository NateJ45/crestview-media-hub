<script lang="ts">
	// The Daily Office, full screen (DESIGN.md "Prayer reader"): one office at a time over the
	// frame, set like a well-made prayer book in Geist. The words are the 1979 Book of Common
	// Prayer (Rite Two, public domain) and the lessons the NIV; `officePart` sorts each line into
	// rubric, speaker, verse and the rest at render time and never changes a word. From 1024px the
	// office's parts sit in a quiet rail beside a centred reading column. Close returns to home.
	import { Button } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import LiturgyText from '#lib/components/faith/LiturgyText.svelte';
	import ReadingRail from '#lib/components/faith/ReadingRail.svelte';
	import { landmarks, liturgyBlocks, officePart, plainBlocks } from '#lib/faith/liturgy.js';
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';
	import type { PageData } from '../../../routes/(team)/my/office/$types';

	let { data }: { data: PageData } = $props();
	const r = $derived(data.reading);
	const season = $derived(r ? (r.season as Season) : null);
	const seasonWord = $derived(season ? SEASON_NAME[season] : '');
	const parts = $derived(
		(r?.office.parts ?? []).map((p, i) => ({
			prefix: `p${i}-`,
			blocks: officePart(p.heading, p.text)
		}))
	);
	const psalms = $derived(
		(r?.psalms ?? []).map((p) => ({ ...p, blocks: liturgyBlocks(p.text, { psalm: true }) }))
	);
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
>
	<header class="bar">
		<nav aria-label="Offices">
			{#each data.offices as o (o.id)}
				<a href="?office={o.id}" aria-current={o.id === data.id ? 'page' : undefined}>
					{o.name.replace(/ Prayer$/, '')}{#if / Prayer$/.test(o.name)}<span class="long">
							&nbsp;Prayer
						</span>{/if}
				</a>
			{/each}
		</nav>
		<Button href="/my" variant="secondary" size="sm">Close</Button>
	</header>

	<div class="body" bind:this={scroller}>
		<div class="layout">
			{#if r && rail.length > 2}
				<aside class="side">
					<ReadingRail items={rail} label="In this office" root={scroller} />
				</aside>
			{/if}
			{#key data.id}
				<article class="sheet">
					{#if r}
						<header class="mast" id="office-top">
							<p class="eyebrow">
								<span class="mark" aria-hidden="true"></span>
								<span>Daily Office</span>
								{#if seasonWord}<span class="dot" aria-hidden="true">·</span>
									<span class="season">{seasonWord}</span>{/if}
								{#if r.label && r.label !== seasonWord}<span class="dot" aria-hidden="true">·</span>
									<span>{r.label}</span>{/if}
							</p>
							<h1>{r.name}</h1>
						</header>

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
						<header class="mast">
							<p class="eyebrow"><span class="mark" aria-hidden="true"></span>Daily Office</p>
							<h1>{data.offices.find((o) => o.id === data.id)?.name}</h1>
						</header>
						<p class="empty">This office has not been added to the hub yet.</p>
					{/if}
				</article>
			{/key}
		</div>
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
		gap: var(--s-3);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
		background: var(--bg);
	}
	nav {
		display: flex;
		flex-wrap: wrap;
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
	@media (pointer: coarse) {
		nav a {
			min-height: 44px;
		}
	}
	/* Narrow phones: the four offices by their first word, so the tabs stay on one row. */
	@media (max-width: 639.98px) {
		.bar {
			padding-inline: var(--s-2) var(--s-3);
		}
		nav {
			gap: 0;
		}
		nav a {
			padding-inline: var(--s-2);
		}
		.long {
			display: none;
		}
	}

	/* The page: a centred reading column; from 1024px the rail sits in the left margin. */
	.body {
		overflow-y: auto;
		scroll-behavior: smooth;
		overscroll-behavior: contain;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding: var(--s-8) var(--s-5) var(--s-16);
	}
	.side {
		display: none;
	}
	.sheet {
		justify-self: center;
		width: min(100%, var(--measure-read));
		min-width: 0;
		animation: reader-in var(--dur-3) var(--ease-out) both;
	}
	@media (min-width: 720px) {
		.layout {
			padding-top: var(--s-12);
		}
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
			top: var(--s-12);
			width: var(--read-rail);
			max-height: calc(100dvh - var(--s-16) - var(--s-12));
			overflow-y: auto;
		}
		.sheet {
			grid-column: 2;
			grid-row: 1;
			width: 100%;
		}
	}

	/* The masthead: a small eyebrow with the season, then the office's name, large and light. */
	.mast {
		margin-bottom: var(--s-10);
		scroll-margin-top: var(--s-6);
	}
	@media (min-width: 720px) {
		.mast {
			padding-inline-start: var(--read-gutter);
		}
	}
	.eyebrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0 0 var(--s-3);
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
		font-size: var(--t-display);
		font-weight: var(--w-regular);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		text-wrap: balance;
	}

	/* Parts follow each other with air; the psalms, lessons and collect open under a ruled head. */
	.part + .part {
		margin-top: var(--s-6);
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
		border-top: 1px solid var(--ln);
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
		font-size: var(--t-read);
		line-height: var(--lh-read);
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
		.sheet {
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
