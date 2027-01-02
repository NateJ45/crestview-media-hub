<script lang="ts">
	// The Worship page's first screen (public lift step 11, 2026-12-12): one photograph across the
	// whole section with a dark gradient on the left behind a calm title, then the button, and the
	// ways in (the band, the choir) as two ruled links. On a phone the picture has the top of the
	// screen to itself and the words stand on the navy under it. No film, no motion, nothing laid
	// over the faces. Every word is in the server render. Patterns from
	// Details: a title set to one side over a full-width photograph (Pacome Pertant), a programme's
	// ruled list of choices (EchoFi, Offforum). DESIGN.md "Worship programme page".
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: HeroBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const ways = $derived(block.ways ?? []);
	const primary = $derived(block.buttons[0]);
	const second = $derived(block.buttons[1]);
</script>

<section class="cover pub-on-stage" id={block.id} aria-labelledby={headId}>
	<div class="pic" aria-hidden={photo ? undefined : 'true'}>
		{#if photo}
			<img
				src={photoSrc(photo, 2400)}
				srcset={photoSrcset(photo)}
				sizes="100vw"
				alt={photo.alt}
				width={photo.width}
				height={photo.height}
				fetchpriority="high"
				decoding="async"
				style:object-position={photo.position}
			/>
		{:else}
			<PhotoPlaceholder tone="photo" icon="camera" />
		{/if}
	</div>
	<div class="shade" aria-hidden="true"></div>
	<div class="words">
		<p class="kicker"><span class="bar" aria-hidden="true"></span>Worship</p>
		<h1 id={headId}>{block.title}</h1>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
		{#if primary || second}
			<div class="act">
				{#if primary}
					<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
				{/if}
				{#if second}
					<Button href={second.href} variant="quiet" size="lg">{second.label}</Button>
				{/if}
			</div>
		{/if}
		{#if ways.length}
			<ul class="ways" aria-label="Ways in">
				{#each ways as w, i (i)}
					<li>
						<a class="way" href={w.href}>
							<span class="wname">{w.label}</span>
							<span class="wtext">{w.text}</span>
							<span class="wgo" aria-hidden="true"><Icon name="arrow-down" size={18} /></span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	.cover {
		position: relative;
		isolation: isolate;
		/* A phone: the picture keeps the top, and the words start where it has faded to navy. On a
		   short phone it gives way, so the button still stands clear of the Dock. */
		--cover-pic: clamp(
			12rem,
			100svh - 24rem,
			40svh
		); /* raw-ok: the picture's share of a phone screen */
		width: 100%;
		padding: calc(var(--cover-pic) - var(--s-10)) var(--pub-gutter) var(--pub-section-tight);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		overflow: clip;
		min-width: 0;
	}
	.pic {
		position: absolute;
		inset: 0 0 auto;
		height: var(--cover-pic);
		background: var(--pub-stage);
	}
	.pic img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.pic :global(.ph),
	.pic :global(.photo) {
		border-radius: 0;
	}
	/* On a phone the picture is clear in the middle: dark under the corners, gone to navy at its
	   foot. From 720px a gradient on the left only (below). */
	.shade {
		position: absolute;
		inset: 0 0 auto;
		height: calc(var(--cover-pic) + 1px);
		background:
			linear-gradient(
				to top,
				var(--pub-stage) 0%,
				color-mix(in srgb, var(--pub-stage) 88%, transparent) 16%,
				color-mix(in srgb, var(--pub-stage) 24%, transparent) 42%,
				transparent 62%
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--pub-stage) 64%, transparent),
				transparent 42%
			);
	}
	.words {
		position: relative;
		display: grid;
		gap: var(--pub-stack-1);
		justify-items: start;
		max-width: 38rem;
		min-width: 0;
	}
	.kicker {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		color: var(--pub-on-stage);
	}
	.bar {
		width: var(--s-5);
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--worship) 40%, var(--pub-on-stage));
	}
	h1 {
		margin: 0;
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		overflow-wrap: break-word;
		hyphens: manual;
	}
	.lede {
		margin: 0;
		max-width: 34rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.ways {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		width: 100%;
		max-width: 34rem;
	}
	/* The line sits between two targets 9px apart (ui:space), not against either. */
	.ways li {
		padding-block: var(--s-1);
		border-top: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 30%, transparent);
	}
	.ways li:last-child {
		border-bottom: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 30%, transparent);
	}
	.way {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: var(--s-4);
		row-gap: var(--s-1);
		min-height: var(--tap);
		padding-block: var(--s-2);
		color: inherit;
		text-decoration: none;
	}
	.wname {
		font-size: var(--t-lg);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
	}
	.wtext {
		grid-row: 2;
		font-size: var(--t-sm);
		text-wrap: pretty;
		color: var(--pub-quiet-on-stage);
	}
	.wgo {
		display: inline-flex;
		grid-area: 1 / 2 / span 2;
		align-self: center;
		color: var(--pub-quiet-on-stage);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.wgo {
			transition: transform var(--dur-2) var(--ease-out);
		}
		.way:hover .wgo {
			transform: translateY(2px);
		}
	}
	.way:hover .wname,
	.way:focus-visible .wname {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.way:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}

	@media (min-width: 640px) {
		.way {
			grid-template-columns: minmax(0, 7rem) minmax(0, 1fr) auto;
			align-items: baseline;
		}
		.wtext {
			grid-row: auto;
		}
		.wgo {
			grid-area: auto;
		}
	}
	/* The dark side: solid behind the words, gone by the right, so the picture stays clear. */
	@media (min-width: 720px) {
		.cover {
			display: grid;
			align-items: end;
			min-height: min(44rem, 100svh);
			padding-top: calc(var(--topline-h) + var(--pub-section-tight));
		}
		.pic,
		.shade {
			inset: 0;
			height: auto;
		}
		.shade {
			background:
				linear-gradient(
					to top,
					color-mix(in srgb, var(--pub-stage) 70%, transparent),
					transparent 45%
				),
				linear-gradient(
					to right,
					color-mix(in srgb, var(--pub-stage) 94%, transparent) 0%,
					color-mix(in srgb, var(--pub-stage) 80%, transparent) 45%,
					transparent 100%
				);
		}
	}
	@media (min-width: 1024px) {
		.cover {
			padding-inline: max(
				var(--pub-gutter),
				calc((100vw - var(--pub-max)) / 2 + var(--pub-gutter))
			);
		}
	}
</style>
