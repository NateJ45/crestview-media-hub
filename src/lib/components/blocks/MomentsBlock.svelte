<script lang="ts">
	// The moments showcase (home), polished 2026-11-29: one band on navy with a proper heading,
	// ONE large lead picture and two big supporting ones, instead of a mosaic of small tiles.
	// Only public-ready library items draw (resolveMoments); fewer than three leaves the job's
	// drawn panel in the gap, never wording. Stills only (a clip shows its poster), so nothing
	// plays or needs a control. Fewer than MIN_STAGE items are topped up with the approved
	// photos. DESIGN.md "Public pages and blocks", "Moments band".
	import { page } from '$app/state';
	import {
		fallbackMoments,
		planMoments,
		resolveMoments,
		type Moment
	} from '#lib/blocks/moments.js';
	import type { MomentsBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { photos } from '#lib/content/photos.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: MomentsBlock } = $props();
	const headId = $derived(`${block.id}-h`);

	const plan = $derived(
		planMoments(
			resolveMoments(block.items, page.data.libraryPhotos, page.data.libraryVideos),
			fallbackMoments(Object.values(photos))
		)
	);
	// The first three pictures that have a still: the lead, then two supporting.
	const shown = $derived(plan.moments.filter((m) => m.still).slice(0, 3));
	const lead = $derived<Moment | undefined>(shown[0]);
	const side = $derived(shown.slice(1));
	const gaps = $derived(Math.max(0, 2 - side.length));
</script>

{#if lead}
	<section class="mo" id={block.id} aria-labelledby={headId} use:reveal>
		<div class="in">
			<h2 id={headId}>{block.title}</h2>
			<div class="board">
				<figure class="lead">
					<img
						src={lead.still!.src}
						srcset={lead.still!.srcset}
						sizes="(min-width: 1024px) 58vw, 100vw"
						alt={lead.alt}
						loading="lazy"
						decoding="async"
						style:object-position={lead.still!.position}
					/>
				</figure>
				{#each side as m (m.id)}
					<figure class="side">
						<img
							src={m.still!.src}
							srcset={m.still!.srcset}
							sizes="(min-width: 1024px) 36vw, 50vw"
							alt={m.alt}
							loading="lazy"
							decoding="async"
							style:object-position={m.still!.position}
						/>
					</figure>
				{/each}
				{#each { length: gaps } as _, i (i)}
					<div class="side gap"><PhotoPlaceholder tone="stream" icon="camera" /></div>
				{/each}
			</div>
		</div>
	</section>
{/if}

<style>
	.mo {
		scroll-margin-top: var(--sticky-top);
		background: var(--chrome);
		color: #ffffff;
		padding: var(--s-12) var(--public-pad);
	}
	.in {
		display: grid;
		gap: var(--s-6);
		max-width: var(--public-max);
		margin-inline: auto;
	}
	h2 {
		margin: 0;
		max-width: 20ch;
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2rem, 5vw, 3.5rem);
		line-height: 1.08;
		letter-spacing: -0.015em;
		color: #ffffff;
		text-wrap: balance;
	}
	.board {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
	}
	figure,
	.gap {
		margin: 0;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: rgba(255, 255, 255, 0.08);
	}
	.lead {
		grid-column: 1 / -1;
		aspect-ratio: 4 / 3;
	}
	.side {
		aspect-ratio: 1;
	}
	img,
	.gap :global(.ph),
	.gap :global(.photo) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 0;
	}
	@media (min-width: 768px) {
		.mo {
			padding-block: clamp(var(--s-12), 8vw, 7rem);
		}
		.board {
			grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
			grid-template-rows: repeat(2, minmax(0, 1fr));
			gap: var(--s-4);
		}
		.lead {
			grid-column: 1;
			grid-row: 1 / span 2;
			aspect-ratio: auto;
			min-height: 26rem;
		}
		.side {
			aspect-ratio: 4 / 3;
		}
	}
</style>
