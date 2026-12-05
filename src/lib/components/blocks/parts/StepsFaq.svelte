<script lang="ts">
	// Questions and answers (round 2, after Details Sidejob and the Details Vault "Accordion").
	// From 1024px: the heading, its note, the live roles line and an approved photo sit in a
	// sticky column on the left; big questions with thin rules fill the right. On phones the photo
	// is a small square beside the heading. Native details (keyboard and screen readers work with
	// no script), one open at a time (the `name` group). Opening grows the answer on a spring
	// curve while its words sharpen from a soft blur; hover nudges the question in and turns the
	// plus. Reduced motion: the answer just appears. The photo is the block's `photo`
	// (media library via resolvePhoto); a ref with no ready picture draws the panel, no ref draws
	// nothing. The roles line (an openRoles "line" block placed right after this one) is handed
	// in by PageBlocks and drawn under the note. With `faces`, "Who to look for" (LeaderFaces) sits
	// between the note and the roles line: a face, first name and role per leader.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { LiveData, OpenRolesBlock as RolesBlock, StepsBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import InlineText from '../InlineText.svelte';
	import OpenRolesBlock from '../OpenRolesBlock.svelte';
	import LeaderFaces from './LeaderFaces.svelte';

	let {
		block,
		line,
		live = {}
	}: {
		block: StepsBlock;
		/** The roles line to draw under the heading (PageBlocks hands it over). */
		line?: RolesBlock;
		live?: LiveData;
	} = $props();
	const headId = $derived(`${block.id}-h`);
	const photo = $derived(block.photo ? resolvePhoto(block.photo, page.data.libraryPhotos) : null);
</script>

<section class="faq" id={block.id} aria-labelledby={headId}>
	<div class="lead">
		<h2 id={headId} class="pub-display-2">{block.title ?? 'Questions'}</h2>
		{#if block.note}<p class="note"><InlineText text={block.note} /></p>{/if}
		{#if block.faces}
			<div class="faces"><LeaderFaces group={block.faces} id={block.id} /></div>
		{/if}
		{#if line}
			<div class="line">
				<OpenRolesBlock
					block={line}
					roles={live.roles ?? []}
					bench={live.bench ?? []}
					placement="lead"
				/>
			</div>
		{/if}
		{#if block.photo}
			<div class="photo">
				<PhotoPlaceholder
					icon="heart"
					photo={photo ?? undefined}
					sizes="(min-width: 1024px) 26vw, 6rem"
				/>
			</div>
		{/if}
	</div>
	<div class="rows">
		{#each block.items as q (q.title)}
			<details name="{block.id}-q">
				<summary>
					<span class="q">{q.title}</span>
					<span class="mark" aria-hidden="true"></span>
				</summary>
				<p class="a">{q.text}</p>
			</details>
		{/each}
	</div>
</section>

<style>
	.faq {
		/* The Vault accordion's sampled spring: quick out, long soft settle. */
		--faq-spring: linear(
			0,
			0.163 5%,
			0.387 10%,
			0.564 15%,
			0.692 20%,
			0.783 25%,
			0.847 30%,
			0.892 35%,
			0.924 40%,
			0.946 45%,
			0.962 50%,
			0.973 55%,
			0.981 60%,
			0.987 65%,
			0.991 70%,
			0.993 75%,
			0.995 80%,
			0.997 85%,
			0.998 90%,
			0.999 95%,
			1
		);
		--faq-open: 600ms;
		display: grid;
		gap: var(--pub-stack-2);
		align-items: start;
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
		interpolate-size: allow-keywords;
	}
	h2 {
		grid-area: head;
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	/* Phone: heading with a small square photo at its end, then the note and the roles line. */
	.lead {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'head photo'
			'note note'
			'faces faces'
			'line line';
		column-gap: var(--s-4);
		row-gap: var(--pub-stack-1);
		align-items: center;
		min-width: 0;
	}
	.note {
		grid-area: note;
		margin: 0;
		max-width: 26rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: var(--pub-quiet);
	}
	.faces {
		grid-area: faces;
		min-width: 0;
	}
	.line {
		grid-area: line;
		min-width: 0;
	}
	.photo {
		grid-area: photo;
		width: 5.5rem;
		aspect-ratio: 1;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--pub-tint);
	}
	.photo :global(img),
	.photo :global(.ph) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		min-height: 0;
		border-radius: 0;
	}
	.rows {
		display: grid;
		min-width: 0;
		border-top: 1px solid var(--pub-rule);
	}
	details {
		border-bottom: 1px solid var(--pub-rule);
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: 3.5rem;
		padding-block: var(--s-5);
		cursor: pointer;
		list-style: none;
		color: var(--pub-ink);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	/* Big questions: a step under the section heading, well over the answer size. */
	.q {
		min-width: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		overflow-wrap: break-word;
		transition: transform var(--dur-3) var(--ease-out);
	}
	/* The plus in a small tinted chip; it turns on hover and becomes a cross when open. */
	.mark {
		position: relative;
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		background: var(--pub-tint);
		transition:
			transform var(--faq-open) var(--faq-spring),
			background-color var(--dur-2) var(--ease-out);
	}
	.mark::before,
	.mark::after {
		content: '';
		position: absolute;
		inset: 19px var(--s-3) auto; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		height: 2px;
		border-radius: var(--r-hair);
		background: var(--pub-ink);
	}
	.mark::after {
		transform: rotate(90deg);
	}
	details[open] .mark {
		transform: rotate(45deg);
		background: color-mix(in srgb, var(--pub-accent) 22%, var(--pub-tint));
	}
	.a {
		margin: 0;
		padding: 0 var(--s-8) var(--s-6) 0;
		max-width: 40rem;
		font-size: var(--t-md);
		line-height: var(--lh-read);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: var(--pub-quiet);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		summary:hover .q {
			transform: translateX(6px);
		}
		details:not([open]) summary:hover .mark {
			transform: rotate(90deg);
		}
	}
	@supports (interpolate-size: allow-keywords) {
		details::details-content {
			block-size: 0;
			overflow: clip;
			transition:
				block-size var(--faq-open) var(--faq-spring),
				content-visibility var(--faq-open) allow-discrete;
		}
		details[open]::details-content {
			block-size: auto;
		}
		.a {
			opacity: 0;
			filter: blur(5px);
			transition:
				opacity var(--faq-open) var(--faq-spring),
				filter var(--faq-open) var(--faq-spring);
		}
		details[open] .a {
			opacity: 1;
			filter: blur(0);
		}
	}
	@media (min-width: 1024px) {
		/* Sidejob's split: the lead takes about a third, the questions the rest. */
		.faq {
			grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
			gap: var(--pub-stack-3);
		}
		.lead {
			position: sticky;
			top: calc(var(--sticky-top, 0px) + var(--s-8));
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'head' 'note' 'faces' 'line' 'photo';
			align-items: start;
		}
		.photo {
			/* The column's full width and square to it: a picture that belongs to the layout, not
			   a snapshot dropped on it (the tilt went in the 2026-12-05 polish pass). */
			width: 100%;
			aspect-ratio: 3 / 2;
			margin-top: var(--s-4);
			border-radius: var(--r-xl);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.q,
		.mark,
		.a,
		details::details-content {
			transition: none;
		}
	}
</style>
