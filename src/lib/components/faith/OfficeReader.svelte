<script lang="ts">
	// The Daily Office, full screen (DESIGN.md "Prayer reader"): one office at a time over the
	// frame, set like a well-made prayer book in Geist. The words are the 1979 Book of Common
	// Prayer (Rite Two, public domain) and the lessons the NIV; `officePart` sorts each line into
	// rubric, speaker, verse and the rest at render time and never changes a word. Each office has
	// an identity colour (its scene's ground, app.css "Office scenes"): the band under its drawn
	// scene (the Advent variant in Advent), the switch's current office, the collect's panel and
	// the arc at the foot. The office reads through by default; "Step by step" shows its parts one
	// at a time, and Aa opens the hub's own text size setting. From 1024px the parts sit in a rail
	// beside the column, and from 1280px a quiet "Today" column lists what is appointed (facts from
	// the day's data, never new words). Close goes back to the hub page the person came from
	// (`?from=`, else the page before in this tab), else home (`officeClose`).
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { safeFrom } from '#lib/back-link.js';
	import { officeClose } from '#lib/faith/pray-now.js';
	import { Button, IconButton, Segmented } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import LiturgyText from '#lib/components/faith/LiturgyText.svelte';
	import ReadingRail from '#lib/components/faith/ReadingRail.svelte';
	import SeasonChip from '#lib/components/faith/SeasonChip.svelte';
	import OfficeScene, { sceneKey } from '#lib/components/faith/OfficeScene.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import {
		foldSeasons,
		isSeasonHeading,
		landmarks,
		liturgyBlocks,
		officePart,
		plainBlocks
	} from '#lib/faith/liturgy.js';
	import { hourWords } from '#lib/faith/select.js';
	import type { OfficeId } from '#lib/faith/texts.js';
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';
	import { expand, slideThumb } from '#lib/motion.js';
	import { MediaQuery } from 'svelte/reactivity';
	import type { PageData } from '../../../routes/(team)/my/office/$types';

	let { data }: { data: PageData } = $props();

	// Switch words on a narrow phone.
	const SHORT: Record<string, string> = {
		morning: 'Morning',
		noonday: 'Noon',
		evening: 'Evening',
		compline: 'Night'
	};

	// Close: back where the person came from. Switching office stays on this page, so it is ignored.
	let cameFrom = $state<string | null>(null);
	afterNavigate(({ from }) => {
		const p = from?.url ? from.url.pathname + from.url.search : null;
		if (p && !p.startsWith('/my/office')) cameFrom = p;
	});
	const fromParam = $derived(safeFrom(page.url));
	const closeHref = $derived(officeClose(fromParam, cameFrom));
	const keepFrom = $derived(fromParam ? `&from=${encodeURIComponent(fromParam)}` : '');

	const r = $derived(data.reading);
	const season = $derived(r ? (r.season as Season) : null);
	const seasonWord = $derived(season ? SEASON_NAME[season] : '');
	const look = $derived(season ? SEASON_LOOK[season] : undefined);
	const scene = $derived(sceneKey(data.id, look));
	const hour = $derived(hourWords(data.id as OfficeId));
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
	// The opening sentences' seasonal headings fold under "Other seasons", today's season showing.
	const rail = $derived(
		r
			? foldSeasons(
					[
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
					],
					season
				)
			: []
	);

	// Steps: the parts grouped at each landmark (a heading or a psalm the office names), then the
	// psalms, the lessons and the collect. The labels are the office's own headings.
	type Step = {
		label: string;
		kind: 'parts' | 'psalms' | 'lessons' | 'collect';
		from: number;
		to: number;
	};
	const steps = $derived.by(() => {
		const out: Step[] = [];
		let from = 0;
		let label = 'The opening';
		parts.forEach((p, i) => {
			// A season's heading over the opening sentences is not a step of its own.
			const mark = landmarks(p.blocks, p.prefix).find(
				(l) => l.label && !isSeasonHeading(l.label)
			)?.label;
			if (mark && i > from) {
				out.push({ label, kind: 'parts', from, to: i });
				from = i;
			}
			if (mark) label = mark;
		});
		if (parts.length > from) out.push({ label, kind: 'parts', from, to: parts.length });
		if (psalms.length) out.push({ label: 'The psalms', kind: 'psalms', from: 0, to: 0 });
		if (r?.lessons.length) out.push({ label: 'The lessons', kind: 'lessons', from: 0, to: 0 });
		if (r?.collect) out.push({ label: 'The collect', kind: 'collect', from: 0, to: 0 });
		return out;
	});

	// Phones keep the view switch and Aa on one row with the short words.
	const narrow = new MediaQuery('max-width: 479.98px', false);
	let view = $state('scroll');
	let step = $state(0);
	let textOpen = $state(false);
	let scroller = $state<HTMLElement | null>(null);
	let tools = $state<HTMLElement | null>(null);
	const stepping = $derived(view === 'steps' && steps.length > 1);
	const current = $derived(steps[Math.min(step, steps.length - 1)]);
	$effect(() => {
		void data.id;
		step = 0;
	});
	function go(to: number) {
		step = Math.max(0, Math.min(steps.length - 1, to));
		tools?.scrollIntoView({ block: 'start' });
	}
</script>

{#snippet psalmsBlock()}
	<section class="movement" id="office-psalms" aria-labelledby="h-psalms">
		<h2 id="h-psalms" class="movement-head">The psalms</h2>
		{#each psalms as p (p.n)}
			<LiturgyText blocks={p.blocks} prefix="ps-" psalm={{ n: p.n, incipit: p.title }} />
		{/each}
		<p class="src">The Psalter of the Book of Common Prayer, 1979.</p>
	</section>
{/snippet}

{#snippet lessonsBlock()}
	{#if r}
		<section class="movement" id="office-lessons" aria-labelledby="h-lessons">
			<h2 id="h-lessons" class="movement-head">The lessons</h2>
			<Passages passages={r.lessons} read />
		</section>
	{/if}
{/snippet}

{#snippet collectBlock()}
	{#if r?.collect}
		<section class="movement collect" id="office-collect" aria-labelledby="h-collect">
			<h2 id="h-collect" class="movement-head">The collect of the week</h2>
			{#if r.collect.title}<p class="collect-title">{r.collect.title}</p>{/if}
			<LiturgyText blocks={plainBlocks(r.collect.text)} />
		</section>
	{/if}
{/snippet}

{#snippet foot()}
	<footer class="colophon">
		<svg class="arc" viewBox="0 0 320 84" aria-hidden="true" focusable="false">
			<path d="M8 80 Q160 -16 312 80" />
			<circle cx="160" cy="32" r="9" />
		</svg>
		<p>From the Book of Common Prayer (1979), Rite Two.</p>
	</footer>
{/snippet}

<div class="office" role="region" aria-label="Daily Office" data-season={look} data-scene={scene}>
	<header class="bar">
		<nav
			aria-label="Offices"
			class="switch"
			use:slideThumb={{ value: data.id, selected: 'a[aria-current="page"]' }}
		>
			<span class="thumb" data-thumb aria-hidden="true"></span>
			{#each data.offices as o (o.id)}
				<a href="?office={o.id}{keepFrom}" aria-current={o.id === data.id ? 'page' : undefined}>
					<span class="long">{o.name}</span><span class="short">{SHORT[o.id] ?? o.name}</span>
				</a>
			{/each}
		</nav>
		<span class="close-wide">
			<Button href={closeHref} variant="secondary" size="sm">Close</Button>
		</span>
		<span class="close-narrow"><IconButton href={closeHref} icon="close" label="Close" /></span>
	</header>

	<div class="body" bind:this={scroller}>
		{#key data.id}
			<div class="page">
				<header class="hour-band" id="office-top">
					<OfficeScene {scene} />
					<div class="band-in">
						<p class="eyebrow">
							<span>Daily Office</span>
							{#if season}<SeasonChip {season} onOffice />{/if}
						</p>
						<h1>{r ? r.name : officeName}</h1>
						<p class="meta">
							<span>{hour}</span>
							{#if r?.label && r.label !== seasonWord}<span class="dot" aria-hidden="true">·</span>
								<span>{r.label}</span>{/if}
						</p>
					</div>
				</header>

				<div class="layout">
					{#if r && rail.length > 2 && !stepping}
						<aside class="side">
							<ReadingRail items={rail} label="In this office" root={scroller} />
						</aside>
					{/if}
					<article class="sheet">
						{#if r}
							<div class="tools" bind:this={tools}>
								{#if steps.length > 1}
									<Segmented
										name="office-view"
										legend="How to read"
										bind:value={view}
										options={[
											{ value: 'scroll', label: narrow.current ? 'Scroll' : 'Read through' },
											{ value: 'steps', label: narrow.current ? 'Steps' : 'Step by step' }
										]}
									/>
								{/if}
								<button
									type="button"
									class="aa"
									aria-expanded={textOpen}
									aria-controls="office-text"
									onclick={() => (textOpen = !textOpen)}
								>
									<span aria-hidden="true">Aa</span><span class="visually-hidden">Text size</span>
								</button>
							</div>
							{#if textOpen}
								<div class="text-panel" id="office-text" transition:expand>
									<TextSizeChoice />
								</div>
							{/if}

							{#if stepping && current}
								<p class="step-where" aria-live="polite">
									<span class="step-n">Step {step + 1} of {steps.length}</span>
									<span>{current.label}</span>
								</p>
								<div class="step-body">
									{#if current.kind === 'parts'}
										{#each parts.slice(current.from, current.to) as p (p.prefix)}
											<section class="part">
												<LiturgyText blocks={p.blocks} prefix={p.prefix} />
											</section>
										{/each}
									{:else if current.kind === 'psalms'}
										{@render psalmsBlock()}
									{:else if current.kind === 'lessons'}
										{@render lessonsBlock()}
									{:else}
										{@render collectBlock()}
									{/if}
								</div>
								<nav class="stepper" aria-label="Steps">
									<div
										class="progress"
										role="progressbar"
										aria-label="Through the office"
										aria-valuemin={1}
										aria-valuemax={steps.length}
										aria-valuenow={step + 1}
										style:--done={(step + 1) / steps.length}
									>
										<span></span>
									</div>
									<div class="step-btns">
										<Button
											variant="secondary"
											icon="arrow-left"
											disabled={step === 0}
											onclick={() => go(step - 1)}
										>
											Back
										</Button>
										<Button
											iconEnd="arrow-right"
											disabled={step >= steps.length - 1}
											onclick={() => go(step + 1)}
										>
											Next
										</Button>
									</div>
								</nav>
								{#if step >= steps.length - 1}{@render foot()}{/if}
							{:else}
								{#each parts as p, i (i)}
									<section class="part">
										<LiturgyText blocks={p.blocks} prefix={p.prefix} />
									</section>
								{/each}
								{#if psalms.length}{@render psalmsBlock()}{/if}
								{#if r.lessons.length}{@render lessonsBlock()}{/if}
								{@render collectBlock()}
								{@render foot()}
							{/if}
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
									<dd>{hour || officeName}</dd>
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
										<dd>
											{#if stepping}{r.collect.title}{:else}<a href="#office-collect">
													{r.collect.title}
												</a>{/if}
										</dd>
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

	/* The bar: the four offices as one segmented control, the current one on its identity colour;
	   Close at the end. */
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
		background: var(--bg);
	}
	.switch {
		position: relative;
		isolation: isolate;
		display: flex;
		min-width: 0;
		padding: var(--s-1);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf2);
	}
	.thumb {
		position: absolute;
		z-index: -1;
		top: 0;
		left: 0;
		transform-origin: left center;
		border-radius: var(--r-pill);
		background: var(--office-bg, var(--ink));
		box-shadow: inset 0 0 0 1px var(--ln2); /* raw-ok: a hairline ring so a dark identity colour reads on a dark track */
	}
	.switch a {
		position: relative;
		flex: 1 1 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--s-8);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		white-space: nowrap;
		text-decoration: none;
		transition: color var(--dur-2) var(--ease-out);
	}
	.switch a:hover {
		color: var(--ink);
	}
	/* without script the current office keeps a static fill; with it the thumb glides */
	.switch a[aria-current='page'] {
		background: var(--office-bg, var(--ink));
		color: var(--office-ink);
		font-weight: var(--w-semi);
	}
	.switch:global([data-thumbed]) a[aria-current='page'] {
		background: none;
	}
	.short,
	.close-narrow {
		display: none;
	}
	@media (pointer: coarse) {
		.switch a {
			min-height: var(--tap);
		}
	}
	/* Phones: one row of short names (Morning, Noon, Evening, Night) and an icon Close. */
	@media (max-width: 639.98px) {
		.bar {
			padding-inline: var(--s-2);
		}
		.switch {
			flex: 1 1 auto;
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
		.switch a {
			padding-inline: var(--s-2);
		}
		:global([data-text='large']) .switch a {
			padding-inline: var(--s-1);
			font-size: var(--t-xs);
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

	/* The band: the office's scene full width, then its title on the identity colour (the
	   scene's ground runs on into it). */
	.hour-band {
		background: var(--office-bg, var(--sf2));
		color: var(--office-ink);
		scroll-margin-top: 0;
	}
	.band-in {
		width: min(100%, var(--measure-read));
		margin-inline: auto;
		padding: var(--s-2) var(--s-5) var(--s-10);
		box-sizing: content-box;
		max-width: calc(100% - 2 * var(--s-5));
	}
	@media (min-width: 720px) {
		.band-in {
			width: min(100%, calc(var(--measure-read) + var(--read-gutter)));
			padding-inline: var(--read-gutter) 0;
			padding-bottom: var(--s-12);
		}
	}
	@media (min-width: 1024px) {
		/* the same columns as the page below, so the title sits over the text */
		.band-in {
			display: grid;
			grid-template-columns:
				minmax(var(--read-rail), 1fr) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				minmax(0, 1fr);
			column-gap: var(--s-10);
			width: auto;
			max-width: none;
			padding-inline: var(--s-8);
		}
		.band-in > * {
			grid-column: 2;
			padding-inline-start: var(--read-gutter);
		}
	}
	@media (min-width: 1280px) {
		.band-in {
			grid-template-columns:
				var(--read-rail) minmax(0, calc(var(--measure-read) + var(--read-gutter)))
				var(--read-rail);
			justify-content: center;
			padding-bottom: var(--s-16);
		}
	}
	.eyebrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: 0 0 var(--s-3);
		color: var(--office-ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.dot {
		color: var(--office-ink2);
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
		margin: var(--s-3) 0 0;
		color: var(--office-ink2);
		font-size: var(--t-base);
	}

	/* The page: a centred reading column; the rail on the left from 1024px, Today on the right
	   from 1280px. */
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding: var(--s-6) var(--s-5) var(--s-16);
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

	/* Tools: read through or step by step, and Aa for the hub's text size. */
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-8);
		scroll-margin-top: var(--s-4);
	}
	.aa {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--s-10);
		min-height: var(--s-10);
		margin-inline-start: auto;
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--bg);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out);
	}
	.aa:hover,
	.aa[aria-expanded='true'] {
		border-color: var(--ln2);
		background: var(--sf2);
	}
	@media (pointer: coarse) {
		.aa {
			min-width: var(--tap);
			min-height: var(--tap);
		}
	}
	.text-panel {
		margin: calc(-1 * var(--s-5)) 0 var(--s-8);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	@media (min-width: 720px) {
		.tools,
		.text-panel,
		.step-where,
		.stepper {
			margin-inline-start: var(--read-gutter);
		}
	}

	/* Step by step: where you are, the step, then Back and Next under a progress line. */
	.step-where {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-2);
		margin: 0 0 var(--s-6);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.step-n {
		color: var(--season-ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.step-body > .movement:first-child {
		margin-top: 0;
	}
	.stepper {
		display: grid;
		gap: var(--s-4);
		margin-top: var(--s-12);
	}
	.progress {
		height: var(--s-1);
		overflow: hidden;
		border-radius: var(--r-pill);
		background: var(--sf2);
	}
	.progress span {
		display: block;
		height: 100%;
		background: var(--office-bg, var(--ink));
		transform: scaleX(var(--done));
		transform-origin: left center;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.step-btns {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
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
	/* The collect: the office's key moment, on its identity colour in a rounded panel. The
	   words keep their own colours through the local --ink, so LiturgyText needs nothing new. */
	.collect {
		--ink: var(--office-ink);
		--ink2: var(--office-ink2);
		--ink3: var(--office-ink2);
		--season-ink: var(--office-ink2);
		--season-mark: var(--office-ink2);
		padding: var(--s-6) var(--s-5) var(--s-8);
		border-radius: var(--r-xl);
		background: var(--office-bg, var(--sf2));
		color: var(--office-ink);
	}
	@media (min-width: 720px) {
		.collect {
			padding: var(--s-8) var(--s-8) var(--s-10) 0;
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

	/* The foot: a drawn arc in the identity colour with a sun at its height, and the source. */
	.colophon {
		display: grid;
		justify-items: center;
		gap: var(--s-3);
		margin-top: var(--s-12);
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
	.arc {
		width: min(100%, 20rem);
		height: auto;
		overflow: visible;
	}
	.arc path {
		fill: none;
		stroke: var(--office-bg, var(--ln2));
		stroke-width: 2; /* raw-ok: the arc's line, in the drawing's own units */
		stroke-linecap: round;
	}
	.arc circle {
		fill: var(--office-bg, var(--ln2));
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
		.switch a,
		.progress span,
		.aa {
			transition: none;
		}
	}
	@keyframes reader-fade {
		from {
			opacity: 0;
		}
	}
</style>
