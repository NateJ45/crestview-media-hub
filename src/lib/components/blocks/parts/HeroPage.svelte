<script lang="ts">
	// The top of an inner page: a big sans title (lines rise from a mask), the lede and the
	// badges, then one large picture opening from the bottom with a gentle drift. With no photo
	// on the block, a staircase of three approved pictures chosen for the page (only /try now).
	// A page whose own thing is the point (/watch's stage, /learn's desk tour) has no strip: the
	// hero goes compact (round 2, after Kononenko and Kinfolk), a smaller title with the lede
	// beside it and little room below, so that thing starts in the first screen at 1440 and 375.
	// The corners are ink here, so the top of the band is plain page colour.
	import { page } from '$app/state';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { clipReveal, lineReveal } from '#lib/components/public/page-motion.js';
	import Badge from '#lib/components/ui/Badge.svelte';
	import { photoSrc, photoSrcset, photos, type Photo } from '#lib/content/photos.js';

	let { block }: { block: HeroBlock } = $props();

	type Key = keyof typeof photos;
	const STRIPS: Record<string, Key[]> = {
		'/try': ['sound', 'hero', 'christmasEve']
	};

	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const strip = $derived.by(() => {
		if (photo) return [];
		const path = page.url.pathname.replace(/^\/preview/, '').replace(/\/$/, '') || '/';
		return (STRIPS[path] ?? [])
			.map((k) => resolvePhoto(mediaRef(photos[k]), page.data.libraryPhotos))
			.filter((p): p is Photo => !!p);
	});
	const headId = $derived(`${block.id}-h`);
</script>

{#snippet pic(p: Photo, sizes: string)}
	<img
		src={photoSrc(p, 1200)}
		srcset={photoSrcset(p)}
		{sizes}
		alt={p.alt}
		width={p.width}
		height={p.height}
		loading="eager"
		decoding="async"
		style:object-position={p.position}
	/>
{/snippet}

<section
	class="hero"
	class:compact={!photo && !strip.length}
	id={block.id}
	aria-labelledby={headId}
>
	<div class="head">
		<h1 id={headId} class="pub-display-1" use:lineReveal>{block.title}</h1>
		<div class="side">
			{#if block.lede}<p class="lede">{block.lede}</p>{/if}
			{#if block.badges.length}
				<p class="badges">
					{#each block.badges as badge, i (i)}
						<Badge tone={i === 0 ? 'ok' : undefined}>{badge}</Badge>
					{/each}
				</p>
			{/if}
		</div>
	</div>

	{#if photo}
		<div class="media single" use:clipReveal={{ delay: 0.25 }}>
			{@render pic(photo, '(min-width: 1320px) 1208px, 100vw')}
		</div>
	{:else if strip.length}
		<div class="media strip">
			{#each strip as p, i (p.stem)}
				<div class="cell c{i}" use:clipReveal={{ delay: 0.2 + i * 0.12 }}>
					{@render pic(
						p,
						i === 0 ? '(min-width: 1024px) 45vw, 100vw' : '(min-width: 1024px) 30vw, 50vw'
					)}
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.hero {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-gutter) var(--s-4);
		background: var(--bg);
		color: var(--ink);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		align-items: end;
	}
	h1 {
		overflow-wrap: break-word;
		hyphens: manual;
	}
	.side {
		display: grid;
		gap: var(--pub-stack-1);
		justify-items: start;
	}
	.lede {
		max-width: 34rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		color: var(--ink2);
		text-wrap: pretty;
	}
	/* Compact: the title one size down, the lede beside it from 768px, little room below. */
	.compact {
		padding-bottom: 0;
		/* The page's own thing follows as this title's content: one --pub-stack-3 below it, not a
		   whole --pub-section (the frame's top padding is pulled up under it). */
		margin-bottom: calc(var(--pub-stack-3) - var(--pub-section));
	}
	.compact h1 {
		font-size: var(--pub-display-1);
	}
	.compact .lede {
		font-size: var(--pub-lede);
	}
	@media (min-width: 720px) {
		.compact .head {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--pub-stack-3);
		}
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}

	.media {
		display: grid;
		gap: var(--pub-grid-gap);
	}
	.single {
		aspect-ratio: 4 / 3;
		border-radius: var(--r-xl);
		overflow: hidden;
		background: var(--sf2);
	}
	.cell {
		position: relative;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* Phone: one wide picture over two squares. */
	.strip {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.c0 {
		grid-column: 1 / -1;
		aspect-ratio: 16 / 10;
	}
	.c1,
	.c2 {
		aspect-ratio: 1;
	}

	@media (min-width: 1024px) {
		.hero {
			gap: var(--pub-stack-3);
			padding-bottom: var(--s-6);
		}
		.hero.compact {
			padding-bottom: 0;
		}
		.head {
			grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
			gap: var(--pub-stack-3);
		}
		.single {
			aspect-ratio: 21 / 9;
		}
		/* A staircase: tall, shorter, shortest, all standing on one line. */
		.strip {
			grid-template-columns: 5fr 4fr 3fr;
			gap: var(--pub-grid-gap);
			align-items: end;
			height: clamp(340px, 36vw, 540px);
		}
		.c0,
		.c1,
		.c2 {
			aspect-ratio: auto;
			grid-column: auto;
		}
		.c0 {
			height: 100%;
		}
		.c1 {
			height: 80%;
		}
		.c2 {
			height: 60%;
		}
	}
</style>
