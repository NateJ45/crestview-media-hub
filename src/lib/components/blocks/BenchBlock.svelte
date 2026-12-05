<script lang="ts">
	// "Who does each job": how many people can do each AV job, live from the rota's Training tab
	// as the team will stand eight weeks out. Counts only, never a name. A big ruled list (after
	// Telha Clarke's roster): jobs with fewer than three people stay in ink with the "wanted"
	// word; the rest are quiet until hovered or focused. Each row opens "Try a Sunday" for that
	// job. Never red: the word and the job colour carry it. Round 2 (after the catalogue's
	// studio-seven-agency-archive): from 1024px, hovering or focusing a row raises that job's
	// photo in a stage under the heading; below 1024px each row carries a small thumb of it
	// instead of the icon tile. Photos come from the page's jobs block (`photos`, see
	// `benchPhotoRefs`) through the media library; none draws the job's panel. Reduced motion:
	// the photos swap with a fade. DESIGN.md "Recruiting blocks".
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { BenchBlock, LiveData } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import type { JobKey } from '#lib/content/hub.js';
	import { photoSrc } from '#lib/content/photos.js';
	import { sem } from '#lib/semantics.js';
	import InlineText from './InlineText.svelte';

	let {
		block,
		bench,
		photos = {}
	}: {
		block: BenchBlock;
		bench: NonNullable<LiveData['bench']>;
		/** Job key to `media:<id>` (PageBlocks fills it with benchPhotoRefs). */
		photos?: Record<string, string>;
	} = $props();
	const WANTED = 3;
	const photoOf = (key: string) => resolvePhoto(photos[key], page.data.libraryPhotos);
	// The stage shows the row in hand, else the first job that wants people, else the first.
	let hovered = $state<string | null>(null);
	const shown = $derived(
		hovered ?? bench.find((r) => r.trained < WANTED)?.key ?? bench[0]?.key ?? null
	);
	const headId = $derived(`${block.id}-h`);
	const people = (n: number) => (n === 0 ? 'No one yet' : n === 1 ? '1 person' : `${n} people`);
</script>

<section class="bench" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
		{#if bench.length}
			<!-- Decoration beside the list (each row names its job), so hidden from screen readers. -->
			<div class="stage" aria-hidden="true">
				{#each bench as r (r.key)}
					<figure class="frame" class:on={r.key === shown} style:--tone="var(--{r.key})">
						<PhotoPlaceholder
							tone={r.key as JobKey}
							icon={sem(`job-${r.key}`).icon}
							photo={photoOf(r.key)}
							sizes="(min-width: 1024px) 34vw, 1px"
						/>
						<figcaption><span class="dot"></span>{r.job}</figcaption>
					</figure>
				{/each}
			</div>
		{/if}
	</div>
	<div class="list-wrap">
		{#if bench.length}
			<ul class="rows" role="list" onpointerleave={() => (hovered = null)}>
				{#each bench as r (r.key)}
					{@const wanted = r.trained < WANTED}
					{@const s = sem(`job-${r.key}`)}
					{@const pic = photoOf(r.key)}
					<li>
						<a
							class="row"
							class:wanted
							href="/try?job={r.key}"
							style:--tone="var(--{r.key})"
							onpointerenter={() => (hovered = r.key)}
							onfocus={() => (hovered = r.key)}
						>
							<span class="tile" aria-hidden="true">
								<Icon name={s.icon} size={22} />
								{#if pic}
									<img
										class="thumb"
										src={photoSrc(pic)}
										alt=""
										width="56"
										height="56"
										loading="lazy"
										decoding="async"
										style:object-position={pic.position}
									/>
								{/if}
							</span>
							<span class="name">{r.job}</span>
							<span class="count">
								<strong>{people(r.trained)}</strong>
								{#if r.learning}<span class="learning">and {r.learning} learning</span>{/if}
							</span>
							<span class="word">
								<span class="dot" aria-hidden="true"></span>
								{wanted ? block.wantedText : block.roomText}
							</span>
							<span class="go" aria-hidden="true"><Icon name="arrow-right" size={20} /></span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if block.button}
			<p class="act">
				<a class="link" href={block.button.href}>
					{block.button.label}<Icon name="arrow-right" size={18} />
				</a>
			</p>
		{/if}
	</div>
</section>

<style>
	/* Beside a self-spaced band (the jobs story, the hub preview) the frame adds no space. */
	:global(.page-wrap[data-rhythm='flush']) > .bench {
		padding-block: var(--pub-section);
	}
	.bench {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.bench {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--pub-stack-3);
			align-items: start;
		}
		.intro {
			position: sticky;
			top: var(--pub-anchor);
		}
	}
	.intro {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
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
	.list-wrap {
		container-type: inline-size;
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--pub-rule);
	}
	/* The rule sits on the item, so neighbouring rows keep 8px between their tap areas. */
	.rows li {
		padding-block: var(--s-1);
		border-bottom: 1px solid var(--pub-rule);
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'tile name go'
			'tile count go'
			'tile word go';
		column-gap: var(--s-4);
		row-gap: var(--s-1);
		align-items: center;
		min-height: max(56px, var(--tap));
		padding-block: var(--s-3);
		color: var(--pub-quiet);
		text-decoration: none;
		transition: color var(--dur-2) var(--ease-out);
	}
	@media (min-width: 640px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) auto auto;
			grid-template-areas:
				'tile name word go'
				'tile count word go';
		}
	}
	.row.wanted,
	.row:hover,
	.row:focus-visible {
		color: var(--pub-ink);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.tile {
		grid-area: tile;
		position: relative;
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: var(--r-sm);
		overflow: hidden;
		color: var(--tone);
		background: color-mix(in srgb, var(--tone) 12%, transparent);
		align-self: start;
	}
	/* Phones and tablets: the job's photo fills the tile, ringed in the job colour. */
	.thumb {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tile:has(.thumb)::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tone);
	}
	/* The stage: one photo per job stacked in one cell, only the row in hand shown. */
	.stage {
		display: none;
	}
	@media (min-width: 1024px) {
		.tile {
			width: 44px;
			height: 44px;
		}
		.thumb {
			display: none;
		}
		.tile:has(.thumb)::after {
			content: none;
		}
		.stage {
			display: grid;
			/* The photo is the column's lead: its full width, square to the text above it. */
			margin-top: var(--pub-stack-1);
			width: 100%;
		}
		.frame {
			grid-area: 1 / 1;
			margin: 0;
			display: grid;
			gap: var(--s-3);
			opacity: 0;
			transform: translateY(12px) scale(0.985);
			transform-origin: 50% 100%;
			transition:
				opacity var(--dur-3) var(--ease-out),
				transform var(--dur-3) var(--ease-out);
			pointer-events: none;
		}
		.frame.on {
			opacity: 1;
			transform: none;
		}
		.frame :global(.photo),
		.frame :global(.ph) {
			aspect-ratio: 3 / 2;
			height: auto;
			min-height: 0;
		}
		.frame figcaption {
			display: inline-flex;
			align-items: center;
			gap: var(--s-2);
			font-size: var(--t-sm);
			font-weight: var(--w-semi);
			color: var(--pub-quiet);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.frame,
		.frame.on {
			transform: none;
		}
	}
	.name {
		grid-area: name;
		/* Sized by the list's own width, so "ProPresenter" stays on one line beside the word. */
		font-size: clamp(
			1.375rem,
			6.5cqi,
			3rem
		); /* raw-ok: clamp tied to viewport height or container width, no --pub step (reported) */
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		overflow-wrap: break-word;
	}
	.count {
		grid-area: count;
		font-size: var(--t-md);
		line-height: var(--lh-body);
	}
	.count strong {
		font-weight: var(--w-semi);
	}
	.learning {
		margin-left: var(--s-1);
	}
	.word {
		grid-area: word;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		justify-self: start;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
		white-space: nowrap;
	}
	/* Only a job that wants people wears the pill, so the word that matters is the one that
	   stands out; "room for more" is a quiet word beside its dot. */
	.wanted .word {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
		color: var(--pub-ink);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tone);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--tone);
	}
	.go {
		grid-area: go;
		color: var(--pub-quiet);
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.row:hover .go {
			transform: translateX(4px);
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
