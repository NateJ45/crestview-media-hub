<script lang="ts">
	// The top of an inner page: a big serif title (lines rise from a mask), the lede and the
	// badges, then one large picture opening from the bottom with a gentle drift. With no photo
	// on the block, a staircase of three approved pictures chosen for the page. The corners
	// are ink here, so the top of the band is plain page colour. On a first visit the hero opens
	// with the deal (public/HeroDeal.svelte): photo cards rise into a stack, then the front one
	// flies into the real picture.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { clipReveal, lineReveal } from '#lib/components/public/page-motion.js';
	import HeroDeal, { shouldDeal } from '#lib/components/public/HeroDeal.svelte';
	import { dealSlug, shuffleSeeded } from '#lib/components/public/deal.js';
	import { Badge } from '#lib/components/ui/index.js';
	import { photoSrc, photoSrcset, photos, type Photo } from '#lib/content/photos.js';

	let { block }: { block: HeroBlock } = $props();

	type Key = keyof typeof photos;
	const STRIPS: Record<string, Key[]> = {
		'/jobs': ['sound', 'pp', 'stream'],
		'/sunday': ['hero', 'christmasEve', 'stream'],
		'/learn': ['pp', 'sound', 'stream'],
		'/get-involved': ['visitor', 'christmasEve', 'hero'],
		'/watch': ['stream', 'hero', 'christmasEve'],
		'/team': ['visitor', 'hero', 'sound'],
		'/try': ['visitor', 'hero', 'christmasEve']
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

	// The deal: decided once, in the browser, when the page opens (the server draws no overlay,
	// so nothing differs at hydration). Five cards: the hero picture in front, four others.
	const DEAL_CARDS = 5;
	const dealing = shouldDeal(page.url.pathname);
	let mounted = $state(false);
	let played = $state(false);
	let singleEl = $state<HTMLElement>();
	let cells = $state<HTMLElement[]>([]);
	const target = $derived(photo ? singleEl : cells[0]);
	onMount(() => {
		mounted = true;
	});
	const slug = $derived(dealSlug(page.url.pathname));
	const front = $derived(photo ?? strip[0]);
	const dealCards = $derived.by(() => {
		if (!front) return [];
		const rest = Object.values(photos)
			.map((p) => resolvePhoto(mediaRef(p), page.data.libraryPhotos))
			.filter((p): p is Photo => !!p && p.stem !== front.stem);
		return [...shuffleSeeded(rest, slug).slice(0, DEAL_CARDS - 1), front];
	});
	// Waits for the deal's first front-card landing before the title lines rise.
	const titleDelay = dealing ? 1.7 : 0;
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

<section class="hero" aria-labelledby={headId}>
	<div class="head">
		<h1 id={headId} use:lineReveal={{ delay: titleDelay }}>{block.title}</h1>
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
		<div class="media single" bind:this={singleEl} use:clipReveal={{ delay: 0.25, clip: !dealing }}>
			{@render pic(photo, '(min-width: 1320px) 1208px, 100vw')}
		</div>
	{:else if strip.length}
		<div class="media strip">
			{#each strip as p, i (p.stem)}
				<div
					class="cell c{i}"
					bind:this={cells[i]}
					use:clipReveal={{ delay: (dealing ? 1.9 : 0.2) + i * 0.12, clip: !(dealing && i === 0) }}
				>
					{@render pic(
						p,
						i === 0 ? '(min-width: 1024px) 45vw, 100vw' : '(min-width: 1024px) 30vw, 50vw'
					)}
				</div>
			{/each}
		</div>
	{/if}
</section>

{#if mounted && dealing && !played && target && dealCards.length}
	<HeroDeal {target} images={dealCards} {slug} ondone={() => (played = true)} />
{/if}

<style>
	.hero {
		display: grid;
		gap: var(--s-8);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--s-8)) var(--public-pad) var(--s-4);
		background: var(--bg);
		color: var(--ink);
	}
	.head {
		display: grid;
		gap: var(--s-5);
		align-items: end;
	}
	h1 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2.75rem, 9vw, 7rem);
		line-height: 1.06;
		letter-spacing: -0.02em;
		text-wrap: balance;
		overflow-wrap: break-word;
		hyphens: manual;
	}
	.side {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
	}
	.lede {
		max-width: 34rem;
		font-size: clamp(1.1875rem, 1.6vw, 1.5rem);
		line-height: 1.45;
		color: var(--ink2);
		text-wrap: pretty;
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}

	.media {
		display: grid;
		gap: var(--s-2);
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
			gap: var(--s-12);
			padding-top: calc(var(--topline-h) + var(--s-12));
			padding-bottom: var(--s-6);
		}
		.head {
			grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
			gap: var(--s-10);
		}
		.single {
			aspect-ratio: 21 / 9;
		}
		/* A staircase: tall, shorter, shortest, all standing on one line. */
		.strip {
			grid-template-columns: 5fr 4fr 3fr;
			gap: var(--s-4);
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
