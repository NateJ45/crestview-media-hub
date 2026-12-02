<script lang="ts">
	// "You will never be guessing" as three cards (polish round, stream 3, 2026-12-02): the dark
	// path band with the heading left and the lede right, then one card per step (watch, shadow,
	// run it). Each card's picture is an approved photo, dimmed, with the matching hub screen
	// rising out of its foot in the generic phone (`cardScreens`: lesson, path, This Sunday).
	// The phones are drawn from placeholder data, never the hub's own. The band keeps its
	// rounded top and runs straight on into "Your first Sunday" (the stack), which closes the
	// story with the rounded bottom. Cards rise in once as they arrive; with no script or with
	// reduced motion they are simply there.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import '../../public/round-edge.css';
	import { cardScreens } from '#lib/blocks/hub-preview.js';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import type { HubPreviewBlock, HubScreen } from '#lib/blocks/types.js';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewBadges from '#lib/components/public/preview/PreviewBadges.svelte';
	import PreviewLesson from '#lib/components/public/preview/PreviewLesson.svelte';
	import PreviewPath from '#lib/components/public/preview/PreviewPath.svelte';
	import PreviewThisSunday from '#lib/components/public/preview/PreviewThisSunday.svelte';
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

{#snippet screen(kind: HubScreen)}
	{#if kind === 'path'}<PreviewPath />
	{:else if kind === 'lesson'}<PreviewLesson />
	{:else if kind === 'badges'}<PreviewBadges />
	{:else}<PreviewThisSunday />{/if}
{/snippet}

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
								{@render screen(kind)}
							</DeviceFrame>
						</div>
					{/if}
				</div>
				<p class="num" aria-hidden="true">{pad(i + 1)}</p>
				<h3 class="pub-title">{step.title}</h3>
				<p class="text">{step.text}</p>
			</li>
		{/each}
	</ol>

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
		line-height: 1.4;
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
		border-radius: calc(var(--r-xl) + 8px);
		background: color-mix(in srgb, var(--pub-on-stage) 6%, var(--pub-stage));
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pub-on-stage) 12%, transparent);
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
	.num {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet-on-stage);
	}
	h3 {
		margin: 0;
		color: var(--pub-on-stage);
	}
	.text {
		margin: 0;
		line-height: 1.5;
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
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
				opacity 700ms var(--ease-out) calc(var(--i) * 90ms),
				transform 700ms var(--ease-out) calc(var(--i) * 90ms);
		}
		:global(html.js:not(.calm)) .shown .phone {
			transform: translateX(-50%);
			transition: transform 900ms var(--ease-out) calc(200ms + var(--i) * 90ms);
		}
	}
	@keyframes hp-failsafe {
		to {
			opacity: 1;
			transform: none;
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
	}
</style>
