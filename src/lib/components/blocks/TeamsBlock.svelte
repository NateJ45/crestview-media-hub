<script lang="ts">
	// The three teams as equals (home, 2026-12-09; colour faces 2026-12-12; DESIGN.md "Teams block").
	// Each panel is its team's colour with a very large name and the picture inset in a frame. From
	// 1024px three tall panels sit side by side, staggered down, and the one you point at or focus opens wider, shows its jobs and
	// plays its clip; below that they stack as full cards and each clip plays while its card is
	// half on screen. Clips are muted and looped with a Pause button; reduced motion and Save-Data
	// start them paused, and with no clip, no script or no ready video the picture simply shows.
	// GSAP (public pages only) rises the panels in and eases the pictures as the page scrolls.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { TeamsBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import Icon from '#lib/components/Icon.svelte';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import { showPoster } from '#lib/components/public/play-in-view.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import { TEAM_INFO } from '#lib/content/teams.js';

	let { block }: { block: TeamsBlock } = $props();
	const headId = $derived(`${block.id}-h`);

	let root = $state<HTMLElement>();
	let active = $state(0);
	let wide = $state(false);
	let held = $state(false);
	let choice = $state<Record<number, boolean>>({});
	const seen: Record<number, boolean> = {};
	const isPaused = (i: number) => choice[i] ?? held;

	function syncClips() {
		root?.querySelectorAll<HTMLVideoElement>('video[data-i]').forEach((v) => {
			const i = Number(v.dataset.i);
			if (seen[i] && !isPaused(i) && (!wide || i === active)) v.play().catch(() => {});
			else v.pause();
		});
	}
	function open(i: number) {
		if (active === i) return;
		active = i;
		syncClips();
	}
	function toggle(i: number) {
		choice[i] = !isPaused(i);
		syncClips();
	}

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		held = reduce || !!nav.connection?.saveData;
		const mq = matchMedia('(min-width: 1024px)');
		const onWide = () => {
			wide = mq.matches;
			syncClips();
		};
		onWide();
		mq.addEventListener('change', onWide);
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					seen[Number((e.target as HTMLElement).dataset.i)] = e.isIntersecting;
				syncClips();
			},
			{ threshold: 0.5 }
		);
		root?.querySelectorAll('video[data-i]').forEach((v) => io.observe(v));
		// Posters wait until their card is within a screen (the photo shows under the clip until
		// then), at the size that card needs (play-in-view `showPoster`, poster.ts).
		const near = new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					if (e.isIntersecting) {
						showPoster(e.target as HTMLVideoElement);
						near.unobserve(e.target);
					}
			},
			{ rootMargin: '100% 0px' }
		);
		root?.querySelectorAll('video[data-i]').forEach((v) => near.observe(v));

		let mm: { revert: () => void } | undefined;
		let gone = false;
		if (!reduce && root)
			loadMotion()
				.then(({ gsap }) => {
					if (gone || !root) return;
					const m = gsap.matchMedia();
					mm = m;
					m.add('(prefers-reduced-motion: no-preference)', () => {
						const panels = root!.querySelectorAll('.panel');
						gsap.from(panels, {
							y: 64,
							opacity: 0,
							duration: 0.9,
							ease: 'power3.out',
							stagger: 0.12,
							scrollTrigger: {
								trigger: root!.querySelector('.panels'),
								start: 'top 85%',
								once: true
							}
						});
						root!.querySelectorAll('.pic').forEach((pic) =>
							gsap.fromTo(
								pic,
								{ scale: 1.14 },
								{
									scale: 1,
									ease: 'none',
									scrollTrigger: {
										trigger: pic,
										start: 'top bottom',
										end: 'bottom top',
										scrub: true
									}
								}
							)
						);
					});
				})
				.catch(() => {});
		return () => {
			gone = true;
			mm?.revert();
			io.disconnect();
			mq.removeEventListener('change', onWide);
		};
	});
</script>

<section class="teams-block" id={block.id} aria-labelledby={headId} bind:this={root}>
	<header class="head">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
	</header>
	<ul class="panels" role="list">
		{#each block.items as item, i (item.team)}
			{@const info = TEAM_INFO[item.team]}
			{@const photo = resolvePhoto(item.photo, page.data.libraryPhotos)}
			{@const clip = pickVideo(item.clip, page.data.libraryVideos)}
			<li
				class="panel"
				class:on={active === i}
				style:--tone="var(--{info.tone})"
				onpointerenter={() => open(i)}
				onfocusin={() => open(i)}
			>
				<article aria-labelledby="{block.id}-t-{i}">
					<h3 id="{block.id}-t-{i}">{item.title}</h3>
					<div class="frame">
						<div class="media" aria-hidden="true">
							{#if photo}
								<img
									class="pic"
									src={photoSrc(photo)}
									srcset={photoSrcset(photo)}
									sizes="(min-width: 1024px) 40vw, 100vw"
									alt=""
									width={photo.width}
									height={photo.height}
									loading="lazy"
									decoding="async"
								/>
							{:else}
								<span class="blank"><Icon name={info.icon} size={64} /></span>
							{/if}
							{#if photo && clip}
								<video
									class="pic clip"
									data-i={i}
									muted
									playsinline
									loop
									preload="none"
									tabindex="-1"
									data-poster={clip.poster ?? undefined}
									data-poster-set={clip.posterSet ?? undefined}
								>
									<source src={clip.src} type="video/mp4" />
								</video>
							{/if}
						</div>
						{#if photo && clip}
							<button
								type="button"
								class="pp"
								aria-label={isPaused(i)
									? `Play the ${item.title} clip`
									: `Pause the ${item.title} clip`}
								onclick={() => toggle(i)}
							>
								<Icon name={isPaused(i) ? 'play' : 'pause'} size={18} />
							</button>
						{/if}
					</div>
					<div class="more">
						<div class="inner">
							<p class="text">{item.text}</p>
							{#if item.points.length}
								<ul class="jobs" role="list" aria-label="Jobs on the {info.name}">
									{#each item.points as p (p)}<li>{p}</li>{/each}
								</ul>
							{/if}
							{#if item.time}<p class="time"><Icon name="clock" size={16} />{item.time}</p>{/if}
							<a class="go" href={item.link.href}>
								{item.link.label}<Icon name="arrow-right" size={18} />
							</a>
						</div>
					</div>
				</article>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* Its own page-coloured band, full width (like the hub preview's), so it rises over the film
	   hero as one sheet with rounded top corners, never see-through. */
	.teams-block {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
	}
	.teams-block::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		border-radius: var(--r-xl) var(--r-xl) 0 0;
		background: var(--pub-paper);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 46rem;
	}
	.eyebrow {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-accent);
	}
	.head h2 {
		margin: 0;
		text-wrap: balance;
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}
	.panels {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--pub-grid-gap);
	}
	.panel {
		position: relative;
		min-width: 0;
		/* The panel's width is its container, so the name scales with it as the open panel grows. */
		container-type: inline-size;
	}
	/* The team's colour is the face of the panel; its words take the page colour, which is the
	   dark ink in the light theme and the light ink in the dark theme, the pair the tone tokens
	   were chosen against (measured in DESIGN.md "Teams block"). */
	.panel article {
		position: relative;
		border-radius: var(--r-xl);
		background: var(--tone);
		color: var(--pub-paper);
		display: grid;
		align-content: start;
		gap: var(--s-4);
		padding: var(--pub-card-pad);
		height: 100%;
	}
	h3 {
		margin: 0;
		font-size: clamp(2.25rem, 17cqi, 5rem); /* raw-ok: scales with its panel (container width) */
		font-weight: var(--w-heavy);
		line-height: 0.95; /* raw-ok: display line height tighter than --lh-tight */
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.frame {
		position: relative;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--pub-stage);
		aspect-ratio: 4 / 3;
		isolation: isolate;
	}
	.media {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.pic {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform-origin: 50% 60%;
	}
	.blank {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--tone) 40%, var(--pub-stage));
		color: var(--pub-on-stage);
	}
	.pp {
		position: absolute;
		top: var(--s-3);
		right: var(--s-3);
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--pub-stage) 70%, transparent);
		color: var(--pub-on-stage);
		cursor: pointer;
	}
	.pp:focus-visible,
	.go:focus-visible {
		outline: 3px solid var(--pub-paper);
		outline-offset: 2px;
	}
	.more {
		display: grid;
	}
	.inner {
		display: grid;
		gap: var(--s-3);
		min-height: 0;
	}
	.text {
		margin: 0;
		max-width: 34rem;
		font-size: var(--t-md);
		line-height: var(--lh-body);
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.jobs li {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--pub-paper);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.time {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
	}
	.go {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-5);
		border-radius: var(--r-btn);
		background: var(--pub-paper);
		color: var(--tone);
		font-weight: var(--w-bold);
		text-decoration: none;
		transition: transform var(--dur-1) var(--press);
	}
	.go:active {
		transform: scale(0.98);
	}
	@media (hover: hover) {
		.go:hover :global(svg) {
			transform: translateX(var(--s-1));
		}
	}
	.go :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}

	/* From 1024px: three panels in a row, staggered down (never tilted); the open one is wider and
	   shows its words. With no hover (touch) every panel stays open. */
	@media (min-width: 1024px) {
		.panels {
			display: flex;
			align-items: stretch;
			/* A floor, not a fixed height: if the open panel's words need more room the row grows to fit
			   and never spills into the next block. */
			min-height: clamp(44rem, 88vh, 54rem);
		}
		.panel {
			flex: 1 1 0;
			display: flex;
			transition: flex-grow var(--dur-scene) var(--ease-in-out);
		}
		.panel:nth-child(2) {
			margin-top: var(--s-16);
		}
		.panel:nth-child(3) {
			margin-top: var(--s-8);
		}
		.panel.on {
			flex-grow: 2.3;
		}
		.panel article {
			flex: 1;
			height: auto;
			grid-template-rows: auto minmax(11rem, 1fr) auto;
			align-content: stretch;
		}
		.frame {
			aspect-ratio: auto;
			min-height: 0;
		}
		/* A closed panel keeps its words in the page (and in reach of a keyboard: focusing a link
		   inside opens the panel) but folded away; the open one unfolds them. */
		.more {
			grid-template-rows: 0fr;
			opacity: 0;
			transition:
				opacity var(--dur-2) var(--ease-out),
				grid-template-rows var(--dur-scene) var(--ease-in-out);
		}
		.inner {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			min-height: 0;
			overflow: hidden;
		}
		/* The folded words fade as well as the wrapper, so nothing in a closed panel counts as shown
		   content hanging below it (ui:space measures each element's own opacity). */
		.panel:not(.on) .more * {
			opacity: 0;
			/* flips only after the wrapper has faded, so closing still fades */
			transition: opacity 0s linear var(--dur-2);
		}
		.panel.on .more {
			grid-template-rows: 1fr;
			opacity: 1;
			transition-delay: var(--dur-2), 0s;
		}
		.panel:not(.on) .clip {
			opacity: 0;
		}
		.clip {
			transition: opacity var(--dur-2) var(--ease-out);
		}
	}
	@media (min-width: 1024px) and (hover: none) {
		.panel .more {
			grid-template-rows: 1fr;
			opacity: 1;
		}
		.panel:not(.on) .more * {
			opacity: 1;
		}
		.panel.on {
			flex-grow: 1;
		}
		.panel:not(.on) .clip {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel,
		.more,
		.clip,
		.go,
		.go :global(svg) {
			transition: none;
		}
	}
</style>
