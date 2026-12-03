<script lang="ts">
	// "You will never be guessing" as three cards (polish round, stream 3, 2026-12-02): the dark
	// path band with the heading left and the lede right, then one card per step (watch, shadow,
	// run it). Each card's picture is an approved photo, dimmed, with the matching hub screen
	// rising out of its foot in the generic phone (`cardScreens`: lesson, path, This Sunday),
	// then the step's words and up to three "what you get" lines (`points`, 2026-12-03).
	// Below the cards, "Inside the app" (2026-12-03, the block's `tour`): a list of up to six
	// hub features drives one big phone (tabs; arrow keys move between them). From 1024px the
	// list sits left with every feature's words and the phone right; narrower, the list is a
	// grid of short names above the phone and the chosen feature's words sit under it.
	// The phones are drawn from placeholder data, never the hub's own. The band keeps its
	// rounded top and runs straight on into "Your first Sunday" (the stack), which closes the
	// story with the rounded bottom. Cards rise in once as they arrive; with no script or with
	// reduced motion they are simply there. Each card may say when its step happens (`when`,
	// wave 2.7): a few words in the numeral's row, so the sequence reads as time, not only 01 to 03.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import '../../public/round-edge.css';
	import { cardScreens } from '#lib/blocks/hub-preview.js';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import type { HubPreviewBlock, HubScreen } from '#lib/blocks/types.js';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewScreen from '#lib/components/public/preview/PreviewScreen.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { photos, photoSrc, photoSrcset } from '#lib/content/photos.js';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	let { block }: { block: HubPreviewBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const kinds = $derived(cardScreens<HubScreen>(block.steps.length, block.screens));
	// With no photos named, the words on screen, the sound desk's worship and the stream (approved,
	// served from the library like everywhere else).
	const CARD_PHOTOS = [photos.pp, photos.sound, photos.stream].map(mediaRef);
	const pics = $derived(
		block.steps.map((_, i) =>
			resolvePhoto(
				(block.photos?.length ? block.photos[i]?.photo : CARD_PHOTOS[i]) ?? null,
				page.data.libraryPhotos
			)
		)
	);
	const pad = (n: number) => String(n).padStart(2, '0');

	// Inside the app.
	const tour = $derived(block.tour ?? []);
	const tourId = $derived(`${block.id}-tour`);
	let cur = $state(0);
	const active = $derived(tour[Math.min(cur, tour.length - 1)]);
	const tabs: HTMLButtonElement[] = $state([]);
	function pick(i: number, focus = false) {
		const n = tour.length;
		if (!n) return;
		cur = (i + n) % n;
		if (focus) tabs[cur]?.focus();
	}
	function onKey(e: KeyboardEvent) {
		const go: Record<string, number> = {
			ArrowDown: cur + 1,
			ArrowRight: cur + 1,
			ArrowUp: cur - 1,
			ArrowLeft: cur - 1,
			Home: 0,
			End: tour.length - 1
		};
		if (!(e.key in go)) return;
		e.preventDefault();
		pick(go[e.key], true);
	}

	let grid = $state<HTMLElement>();
	let shown = $state(false);
	onMount(() => {
		if (!grid) return;
		const io = new IntersectionObserver(
			([e]) => {
				if (!e.isIntersecting) return;
				shown = true;
				io.disconnect();
			},
			{ rootMargin: '0px 0px -15% 0px' }
		);
		io.observe(grid);
		return () => io.disconnect();
	});
</script>

<section class="band edge-top-before" id={block.id} aria-labelledby={headId} data-joined>
	<header class="head">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
	</header>

	<ol class="cards" class:shown bind:this={grid}>
		{#each block.steps as step, i (i)}
			{@const kind = kinds[i]}
			{@const pic = pics[i]}
			<li class="card" style:--i={i}>
				<div class="pic">
					{#if pic}
						<img
							class="bg"
							src={photoSrc(pic)}
							srcset={photoSrcset(pic)}
							sizes="(min-width: 1024px) 30vw, 92vw"
							alt=""
							loading="lazy"
							decoding="async"
							style:object-position={pic.position}
						/>
					{/if}
					{#if kind}
						<div class="phone">
							<DeviceFrame label={previewFixture.describe[kind]}>
								<PreviewScreen {kind} />
							</DeviceFrame>
						</div>
					{/if}
				</div>
				<p class="meta">
					<span class="num" aria-hidden="true">{pad(i + 1)}</span>
					{#if step.when}<span class="when">{step.when}</span>{/if}
				</p>
				<h3 class="pub-title">{step.title}</h3>
				<p class="text">{step.text}</p>
				{#if step.points?.length}
					<ul class="points">
						{#each step.points as point (point)}
							<li><span class="tick"><Icon name="check" size={14} stroke={2.5} /></span>{point}</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ol>

	{#if tour.length && active}
		<div class="tour">
			{#if block.tourTitle}<h3 class="tour-title pub-title" id="{tourId}-h">
					{block.tourTitle}
				</h3>{/if}
			<div class="tour-body">
				<div
					class="tabs"
					role="tablist"
					aria-orientation="vertical"
					aria-labelledby={block.tourTitle ? `${tourId}-h` : undefined}
					tabindex="-1"
					onkeydown={onKey}
				>
					{#each tour as item, i (i)}
						<button
							bind:this={tabs[i]}
							type="button"
							role="tab"
							id="{tourId}-t{i}"
							aria-selected={i === cur}
							aria-controls="{tourId}-p"
							tabindex={i === cur ? 0 : -1}
							class="tab"
							class:on={i === cur}
							onclick={() => pick(i)}
						>
							<span class="ti"><Icon name={previewFixture.icons[item.screen]} size={18} /></span>
							<span class="tt">{item.title}</span>
							<span class="tx">{item.text}</span>
						</button>
					{/each}
				</div>
				<div class="stage" role="tabpanel" id="{tourId}-p" aria-labelledby="{tourId}-t{cur}">
					<div class="big">
						<DeviceFrame label={previewFixture.describe[active.screen]}>
							{#each tour as item, i (i)}
								<div class="layer" class:on={i === cur}><PreviewScreen kind={item.screen} /></div>
							{/each}
						</DeviceFrame>
					</div>
					<p class="cap" aria-hidden="true">
						<strong>{active.title}.</strong>
						{active.text}
					</p>
				</div>
			</div>
		</div>
	{/if}

	{#if block.note}<p class="note">{block.note}</p>{/if}
</section>

<style>
	.band {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	.band::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-stage);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	h2 {
		color: var(--pub-on-stage);
		max-width: 14em;
		overflow-wrap: break-word;
	}
	.lede {
		margin: 0;
		max-width: 30em;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--pub-grid-gap);
	}
	.card {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-2) var(--pub-card-pad);
		border-radius: calc(var(--r-xl) + var(--r-xs));
		background: color-mix(in srgb, var(--pub-on-stage) 6%, var(--pub-stage));
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pub-on-stage) 12%, transparent); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		min-width: 0;
	}
	.card > :not(.pic) {
		margin-inline: calc(var(--pub-card-pad) - var(--s-2));
	}
	.pic {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: color-mix(in srgb, var(--pub-on-stage) 10%, var(--pub-stage));
		margin-bottom: var(--s-3);
	}
	.bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		filter: saturate(0.85);
	}
	/* A soft wash so the phone reads against any picture. */
	.pic::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			to top,
			color-mix(in srgb, var(--pub-stage) 70%, transparent),
			color-mix(in srgb, var(--pub-stage) 25%, transparent)
		);
		pointer-events: none;
	}
	/* The phone rises out of the card's foot: only its top half shows. */
	.phone {
		--frame-w: 100%;
		position: absolute;
		z-index: 1;
		left: 50%;
		top: 14%;
		width: 46%;
		transform: translateX(-50%);
		transition: transform var(--dur-3) var(--ease-out);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.card:hover .phone {
			transform: translate(-50%, -10px);
		}
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		margin-block: 0;
		min-width: 0;
	}
	.num {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet-on-stage);
	}
	.when {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--pub-on-stage);
	}
	h3 {
		margin: 0;
		color: var(--pub-on-stage);
	}
	.text {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	/* What you get at this step: short lines, a tick beside each, divided by hairlines. */
	.points {
		display: grid;
		margin-top: var(--s-2);
		padding: 0;
		list-style: none;
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 14%, transparent);
	}
	.points li {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: start;
		gap: var(--s-2);
		padding-block: var(--s-2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--pub-on-stage);
		border-bottom: 1px solid color-mix(in srgb, var(--pub-on-stage) 14%, transparent);
	}
	.points li:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.tick {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		margin-top: -1px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--pub-accent) 26%, var(--pub-stage));
		color: var(--pub-on-stage);
	}
	.note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}

	/* Inside the app: a list of features drives one big phone. */
	.tour {
		display: grid;
		gap: var(--pub-stack-1);
		margin-top: var(--pub-stack-1);
		min-width: 0;
	}
	.tour-body {
		display: grid;
		gap: var(--pub-grid-gap);
		padding: var(--s-3);
		border-radius: calc(var(--r-xl) + var(--r-xs));
		background: color-mix(in srgb, var(--pub-on-stage) 6%, var(--pub-stage));
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pub-on-stage) 12%, transparent); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		min-width: 0;
	}
	/* Two short names a row where they fit whole, else one (320px, or Large text). */
	.tabs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: var(--s-1);
		min-width: 0;
	}
	.tabs:focus {
		outline: none;
	}
	.tab {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		column-gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-3);
		border: 0;
		border-radius: var(--r-lg);
		background: transparent;
		color: var(--pub-quiet-on-stage);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-2) ease,
			color var(--dur-2) ease,
			box-shadow var(--dur-2) ease;
	}
	.tab:hover {
		background: color-mix(in srgb, var(--pub-on-stage) 6%, transparent);
		color: var(--pub-on-stage);
	}
	.tab:focus-visible {
		outline: 2px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.tab.on {
		background: color-mix(in srgb, var(--pub-on-stage) 11%, transparent);
		box-shadow: inset 3px 0 0 var(--pub-accent);
		color: var(--pub-on-stage);
	}
	.ti {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--pub-on-stage) 9%, transparent);
	}
	.tab.on .ti {
		background: var(--pub-accent);
		color: var(--white);
	}
	.tt {
		font-size: var(--t-base, 1rem);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		overflow-wrap: break-word;
		hyphens: manual;
	}
	/* Narrow: the short names only; the chosen feature's words sit under the phone. */
	.tx {
		display: none;
	}
	.stage {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: var(--s-4);
		padding: var(--s-4) var(--s-2) var(--s-3);
		min-width: 0;
	}
	.big {
		--frame-w: 100%;
		width: min(270px, 74%);
	}
	.layer {
		position: absolute;
		inset: 0;
		opacity: 0;
		visibility: hidden;
		transform: translateY(10px);
		transition:
			opacity var(--dur-3) ease,
			transform var(--dur-3) var(--ease-out),
			visibility 0s linear var(--dur-3);
	}
	.layer.on {
		opacity: 1;
		visibility: visible;
		transform: none;
		transition-delay: 0s;
	}
	.cap {
		margin: 0;
		max-width: 30em;
		font-size: var(--t-base, 1rem);
		line-height: var(--lh-body);
		text-align: center;
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.cap strong {
		color: var(--pub-on-stage);
	}
	@media (prefers-reduced-motion: reduce) {
		.layer {
			transform: none;
			transition: none;
		}
	}

	/* Arriving: each card rises, then its phone slides up into place. Hidden only with scripts on
	   and motion allowed (set before first paint), and lifted by the observer; a CSS failsafe
	   shows them anyway after 3s. */
	@media (prefers-reduced-motion: no-preference) {
		:global(html.js:not(.calm)) .card {
			opacity: 0;
			transform: translateY(28px);
			animation: hp-failsafe 0s 3s forwards;
		}
		:global(html.js:not(.calm)) .phone {
			transform: translate(-50%, 18%);
		}
		:global(html.js:not(.calm)) .shown .card {
			opacity: 1;
			transform: none;
			animation: none;
			transition:
				opacity var(--dur-3) var(--ease-out) calc(var(--i) * var(--dur-1)),
				transform var(--dur-3) var(--ease-out) calc(var(--i) * var(--dur-1));
		}
		:global(html.js:not(.calm)) .shown .phone {
			transform: translateX(-50%);
			transition: transform 900ms var(--ease-out) calc(var(--dur-2) + var(--i) * var(--dur-1)); /* raw-ok: long staged reveal, past --dur-3 */
		}
	}
	@keyframes hp-failsafe {
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (min-width: 640px) {
		.tabs {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 640px) and (max-width: 1023.98px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.card:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
		.card:last-child:nth-child(odd) .pic {
			aspect-ratio: 16 / 7;
		}
		.card:last-child:nth-child(odd) .phone {
			width: 24%;
		}
	}
	@media (min-width: 1024px) {
		.head {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: end;
			column-gap: var(--pub-grid-gap);
		}
		.lede {
			justify-self: end;
		}
		.cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		/* Wide: the list with every feature's words on the left, the phone on the right. */
		.tour-body {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: center;
			padding: var(--s-3);
		}
		.tabs {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--s-1);
		}
		.tab {
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-rows: auto auto;
			align-items: start;
			row-gap: var(--s-h);
			padding: var(--s-3) var(--s-4);
		}
		.ti {
			grid-row: 1 / span 2;
			width: 40px;
			height: 40px;
		}
		.tt {
			font-size: var(--t-lg, 1.125rem);
		}
		.tx {
			display: block;
			grid-column: 2;
			font-size: var(--t-base, 1rem);
			line-height: var(--lh-body);
			color: var(--pub-quiet-on-stage);
		}
		.tab.on .tx {
			color: color-mix(in srgb, var(--pub-on-stage) 85%, transparent);
		}
		.stage {
			padding-block: var(--s-4);
		}
		.big {
			width: min(290px, 100%);
		}
		.cap {
			display: none;
		}
	}
</style>
