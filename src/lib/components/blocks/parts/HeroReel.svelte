<script lang="ts">
	// The home hero (variant "reel"). A full-screen video (or, without one, the stills as a slow
	// cross-cut reel) plays through giant words knocked out of a navy panel. The headline, the
	// line under it and the buttons are real HTML, on screen from the first frame and never
	// hidden. Scrolling one extra screen zooms the letters until the footage is full bleed, over
	// a CSS sticky stage: no pin, no snap, no hijack, and "Skip intro" jumps past it. GSAP is
	// loaded in onMount only (DESIGN.md "Motion") and nothing needs it to be usable. Reduced
	// motion: a plain 100svh hero, nothing playing until the visitor presses Play. White text
	// only ever sits on the navy panel or a scrim.
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { splitKnockout } from '#lib/blocks/fan.js';
	import {
		ZOOM,
		fitLines,
		guessWidth,
		knockoutBox,
		knockoutLineCount,
		splitLede
	} from '#lib/blocks/reel-fit.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import Button from '#lib/components/ui/Button.svelte';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import ReelJobs from './ReelJobs.svelte';

	let { block }: { block: HeroBlock } = $props();
	const uid = $props.id();

	const wide = $derived(pickVideo(block.video, page.data.libraryVideos));
	const tall = $derived(pickVideo(block.videoTall, page.data.libraryVideos));
	const stills = $derived(
		(block.stills ?? [])
			.map((s) => resolvePhoto(s.photo, page.data.libraryPhotos))
			.filter((p): p is NonNullable<typeof p> => !!p)
	);
	const hasVideo = $derived(!!(wide ?? tall));
	const poster = $derived(
		(wide ?? tall)?.poster ?? (stills[0] ? photoSrc(stills[0], 1200) : undefined)
	);
	const knockout = $derived(block.knockout?.trim() || block.title);
	const primary = $derived(block.buttons[0]);
	const second = $derived(block.buttons[1]);
	const lede = $derived(splitLede(block.lede));
	const canMove = $derived(hasVideo || stills.length > 0);

	// ---- the knockout words, fitted to the room above the real words ----
	let W = $state(1000);
	let H = $state(600);
	// The real words' top and right edge on the stage (a guess until measured).
	let bodyTop = $state(430);
	let bodyRight = $state(970);
	let lineCount = $state(2);
	let fitted = $state(false);
	const box = $derived(knockoutBox(W, H, { top: bodyTop, right: bodyRight }));
	const lines = $derived(splitKnockout(knockout, lineCount).map((l) => l.toUpperCase()));
	// Each line is scaled on its own to fill the box; until it is measured, a guess.
	let measured = $state<number[]>([]);
	const fit = $derived(
		fitLines(
			lines.map((l, i) => measured[i] || guessWidth(l)),
			box,
			{ maxScale: W < H ? 2.8 : 1.35 }
		)
	);
	let lineEls = $state<SVGTextElement[]>([]);
	let measuring = $state(false);

	// ---- state ----
	let still = $state(false); // reduced motion, or no GSAP: the plain 100svh hero
	let paused = $state(false);

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let body = $state<HTMLElement>();
	let after = $state<HTMLElement>();
	let media = $state<HTMLElement>();
	let video = $state<HTMLVideoElement>();
	let zoomEl = $state<SVGGElement>();
	let navyEl = $state<SVGRectElement>();

	let resync: (() => void) | undefined;
	let reel: { pause: (at?: number) => unknown; play: () => unknown } | undefined;

	// Measure every line at font-size 100 (the real font, once it has loaded), then let `fit`
	// scale each one into the box.
	async function measure() {
		if (!stage || !body) return;
		W = stage.clientWidth;
		H = stage.clientHeight;
		const at = stage.getBoundingClientRect();
		const words = body.getBoundingClientRect();
		bodyTop = words.top - at.top;
		bodyRight = words.right - at.left;
		lineCount = knockoutLineCount(knockout, box.width / box.height);
		measuring = true;
		await tick();
		measured = lines.map((_, i) => lineEls[i]?.getBBox().width ?? 0);
		measuring = false;
		await tick();
		fitted = measured.every((w) => w > 0);
	}

	function applyPause() {
		if (paused) {
			video?.pause();
			reel?.pause();
		} else {
			video?.play().catch(() => {});
			reel?.play();
		}
	}
	function toggle() {
		paused = !paused;
		applyPause();
	}
	// "Skip intro" is a plain link to what follows the hero. With scripts the scroll
	// is smooth (not under reduced motion) and focus goes along, with no history entry.
	function skip(e: MouseEvent) {
		if (!after || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		after.focus({ preventScroll: true });
		after.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
	}

	// SvelteKit resets or restores the scroll AFTER a page mounts: look again once it has.
	afterNavigate(() => {
		requestAnimationFrame(() => requestAnimationFrame(() => resync?.()));
	});

	onMount(() => {
		let alive = true;
		let mm: { revert: () => void } | undefined;
		const lazy = root?.querySelectorAll<HTMLImageElement>('img.still[loading="lazy"]');

		// Reduced motion is known at once: hold the video on its poster before it starts.
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			still = true;
			paused = true;
			video?.pause();
		}

		// The stills after the first load a moment later, so the reel never shows a gap.
		const warm = setTimeout(() => lazy?.forEach((img) => (img.loading = 'eager')), 1200);

		// The letters are fitted without waiting for GSAP. Fonts, window size, orientation and
		// text size change them or the words below, so fit again.
		let raf = 0;
		const refit = () => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(() => {
				if (alive) measure().then(() => resync?.());
			});
		};
		const ro = new ResizeObserver(refit);
		document.fonts?.ready.then(() => {
			if (!alive || !stage || !body) return;
			ro.observe(stage);
			ro.observe(body);
		});
		// The page may come back from the back/forward cache with its old scroll.
		const onShow = () => resync?.();
		addEventListener('pageshow', onShow);

		loadMotion()
			.then(async ({ gsap, ScrollTrigger }) => {
				if (!alive || !root) return;
				const q = gsap.utils.selector(root);

				mm = gsap.matchMedia();
				(mm as ReturnType<typeof gsap.matchMedia>).add(
					{
						motion: '(prefers-reduced-motion: no-preference)',
						reduce: '(prefers-reduced-motion: reduce)'
					},
					(ctx) => {
						const { reduce } = ctx.conditions as Record<string, boolean>;
						still = !!reduce;

						// The still reel: a hard cut every 1.6s, each one pushing in slowly.
						const imgs = q('img.still') as HTMLElement[];
						if (!hasVideo && imgs.length > 1) {
							gsap.set(imgs, { opacity: 0, zIndex: 0, scale: 1.06 });
							const tl = gsap.timeline({ repeat: -1 });
							imgs.forEach((img, i) => {
								const t = i * 1.6;
								tl.set(img, { opacity: 1, zIndex: 2 }, t)
									.fromTo(img, { scale: 1.06 }, { scale: 1.12, duration: 1.6, ease: 'none' }, t)
									.set(img, { opacity: 0, zIndex: 0 }, t + 1.6);
							});
							reel = tl;
						} else if (!hasVideo && imgs.length === 1) {
							reel = gsap.fromTo(
								imgs[0],
								{ scale: 1.06 },
								{ scale: 1.12, duration: 6, ease: 'sine.inOut', yoyo: true, repeat: -1 }
							);
						}

						if (reduce) {
							// Nothing moves until the visitor asks: the poster frame, the first still.
							paused = true;
							video?.pause();
							reel?.pause(0);
							// A reel paused at 0 has not drawn its first cut yet.
							if (imgs[0]) gsap.set(imgs[0], { opacity: 1, zIndex: 2 });
							return () => {
								reel = undefined;
							};
						}
						paused = false;
						video?.play().catch(() => {});
						paused = false;
						video?.play().catch(() => {});

						// One screen of runway over the sticky stage: the letters zoom and the navy fades.
						// The scroll is the visitor's own, never pinned or snapped.
						const tl = gsap.timeline({
							defaults: { ease: 'none' },
							scrollTrigger: {
								trigger: root,
								start: 'top top',
								end: 'bottom bottom',
								scrub: 0.3,
								invalidateOnRefresh: true
							}
						});
						tl.fromTo(
							zoomEl!,
							{ scale: 1 },
							{
								scale: 16,
								svgOrigin: () => `${box.x + box.width / 2} ${box.y + box.height / 2}`,
								ease: 'power2.in',
								duration: ZOOM.end
							},
							0
						)
							.to(navyEl!, { opacity: 0, duration: ZOOM.end - ZOOM.fadeFrom }, ZOOM.fadeFrom)
							.to(media!, { scale: 1.08, duration: 1 }, 0);
						// Land on the real scroll position at once (a page restored mid-hero, or a scroll
						// reset that has not happened yet), with no scrub lag.
						const jump = () => {
							const st = tl.scrollTrigger;
							if (!st) return;
							st.update();
							tl.progress(st.progress);
						};
						jump();
						resync = () => {
							ScrollTrigger.refresh();
							jump();
						};

						return () => {
							reel = undefined;
							resync = undefined;
							tl.scrollTrigger?.kill();
							tl.kill();
						};
					}
				);
				// Settle, then look again: layout and the restored scroll are all final by now.
				await tick();
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				if (alive) resync?.();
			})
			.catch(() => {
				// No GSAP (blocked or offline): the plain hero, never a half-open one.
				still = true;
			});

		return () => {
			alive = false;
			clearTimeout(warm);
			cancelAnimationFrame(raf);
			ro.disconnect();
			removeEventListener('pageshow', onShow);
			mm?.revert();
		};
	});
</script>

<section class="reel" class:is-static={still} bind:this={root} aria-labelledby="{uid}-h">
	<div class="sticky">
		<div class="stage" bind:this={stage}>
			<div class="media" bind:this={media}>
				{#if hasVideo}
					<video
						bind:this={video}
						muted
						playsinline
						loop
						autoplay
						preload="metadata"
						{poster}
						aria-hidden="true"
						tabindex="-1"
					>
						{#if wide && tall}
							<source media="(orientation: portrait)" src={tall.src} type="video/mp4" />
						{/if}
						<source src={(wide ?? tall)!.src} type="video/mp4" />
					</video>
				{:else if stills.length}
					{#each stills as s, i (i)}
						<img
							class="still"
							class:first={i === 0}
							src={photoSrc(s, 1200)}
							srcset={photoSrcset(s)}
							sizes="100vw"
							alt=""
							width={s.width}
							height={s.height}
							loading={i < 2 ? 'eager' : 'lazy'}
							fetchpriority={i === 0 ? 'high' : undefined}
							decoding="async"
							style:object-position={s.position}
						/>
					{/each}
				{:else}
					<div class="blank"></div>
				{/if}
			</div>

			<!-- The knockout: navy with the words cut out, so the footage plays through the letters. -->
			<svg
				class="knock"
				class:ready={fitted}
				viewBox="0 0 {W} {H}"
				preserveAspectRatio="none"
				aria-hidden="true"
				focusable="false"
			>
				<defs>
					<mask id="{uid}-m" maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
						<rect x="0" y="0" width={W} height={H} fill="#fff" />
						<g bind:this={zoomEl}>
							{#each lines as line, i (i)}
								<text
									bind:this={lineEls[i]}
									class="word"
									font-size={measuring ? 100 : fit[i].size}
									x="0"
									y="0"
									transform="translate({box.x + box.width / 2} {fit[i].baseline}) scale(1 {measuring
										? 1
										: fit[i].scaleY})"
									text-anchor="middle"
								>
									{line}
								</text>
							{/each}
						</g>
					</mask>
				</defs>
				<rect
					bind:this={navyEl}
					class="navy"
					x="0"
					y="0"
					width={W}
					height={H}
					mask="url(#{uid}-m)"
				/>
			</svg>
		</div>

		<div
			class="scrim"
			style:--words={fitted ? `${Math.round(H - bodyTop)}px` : null}
			aria-hidden="true"
		></div>

		<div class="content">
			<div class="body" bind:this={body}>
				<div class="words">
					<h1 id="{uid}-h">{block.title}</h1>
					<p class="lede">
						{lede[0]}
						{#if lede[1]}<span class="more">{lede[1]}</span>{/if}
					</p>
				</div>
				<div class="actions">
					{#if primary}
						<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
					{/if}
					{#if second}
						<a class="plain tap" href={second.href}>{second.label}</a>
					{/if}
				</div>
			</div>
		</div>

		<!-- One pill for both controls: pause the moving background, or skip to what follows. -->
		<div class="ctrl" role="group" aria-label="Intro controls">
			{#if canMove}
				<span class="pause">
					<IconButton
						icon={paused ? 'resume' : 'pause'}
						label={paused ? 'Play the moving background' : 'Pause the moving background'}
						aria-pressed={paused}
						onclick={toggle}
					/>
				</span>
				<span class="sep" aria-hidden="true"></span>
			{/if}
			<a class="skip tap" href="#{uid}-after" onclick={skip}>Skip intro</a>
		</div>
	</div>
</section>

<!-- Where "Skip intro" lands: the first thing after the hero. -->
<div class="after" id="{uid}-after" tabindex="-1" bind:this={after}>
	{#if block.jobs !== 'hide'}
		<ReelJobs />
	{/if}
</div>

<style>
	/* Two screens tall: the stage sticks for one screen of scroll while the letters zoom. */
	.reel {
		--reel-navy: #02163c; /* the film's navy veil: fixed, in both themes */
		--screen: max(100svh, 360px);
		position: relative;
		height: calc(var(--screen) * 2);
		background: var(--chrome);
		color: var(--side-ink-strong);
		isolation: isolate;
	}
	.sticky {
		position: sticky;
		top: 0;
		height: var(--screen);
		overflow: hidden;
	}

	/* ---------- Media ---------- */
	.stage {
		position: absolute;
		inset: 0;
		z-index: 0;
		isolation: isolate;
	}
	.media {
		position: absolute;
		inset: 0;
		overflow: hidden;
		isolation: isolate;
		z-index: 0;
		transform-origin: 50% 50%;
	}
	.media video,
	.still,
	.blank {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.still {
		opacity: 0;
	}
	.still.first {
		opacity: 1;
	}
	.blank {
		background: linear-gradient(135deg, var(--chrome), var(--pp) 140%);
	}
	/* The opening: the footage is there at once, then the letters settle over it. Nothing waits
	   for it, so a scroll or a key press never has to. */
	.knock {
		z-index: 1;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		transform: scale(1.06);
		pointer-events: none;
		transition:
			opacity var(--dur-3) var(--ease-out, ease-out),
			transform var(--dur-3) var(--ease-out, ease-out);
	}
	.knock.ready {
		opacity: 1;
		transform: none;
	}
	.navy {
		fill: var(--chrome);
	}
	.word {
		font-family: var(--sans);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
		fill: var(--black);
		dominant-baseline: alphabetic;
	}

	/* ---------- The real words: on screen from the first frame ---------- */
	/* Dark behind the real words (--words is how far up they reach), clear above them, so the
	   letters stay bright. Behind the corner controls too. */
	.scrim {
		position: absolute;
		z-index: 1;
		inset: 0;
		pointer-events: none;
		background:
			linear-gradient(
				180deg,
				color-mix(in srgb, var(--reel-navy) 60%, transparent) 0%,
				color-mix(in srgb, var(--reel-navy) 0%, transparent) 120px
			),
			linear-gradient(
				0deg,
				color-mix(in srgb, var(--reel-navy) 95%, transparent) 0,
				color-mix(in srgb, var(--reel-navy) 88%, transparent) var(--words, 55%),
				color-mix(in srgb, var(--reel-navy) 40%, transparent) calc(var(--words, 55%) + 24px),
				color-mix(in srgb, var(--reel-navy) 0%, transparent) calc(var(--words, 55%) + 72px)
			);
	}
	.content {
		position: absolute;
		z-index: 2;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		/* Clear of the floating nav pill at the bottom centre. */
		padding: 0 var(--pub-gutter) calc(var(--dock-h, var(--s-16)) + var(--s-10));
		pointer-events: none;
	}
	.body {
		display: grid;
		gap: var(--s-4);
		pointer-events: auto;
	}
	.words {
		display: grid;
		gap: var(--s-2);
		max-width: 46rem;
	}
	h1 {
		margin: 0;
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: clamp(
			1.75rem,
			min(8.4vw, 5.4svh),
			2.75rem
		); /* raw-ok: clamp tied to viewport height or container width, no --pub step (reported) */
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--white);
		text-wrap: balance;
	}
	.lede {
		margin: 0;
		max-width: 40rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--white);
	}
	/* Clear space above the buttons: they never share a line with another control. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-5);
		margin-top: var(--s-3);
	}
	.actions :global(.btn.primary) {
		background: var(--white);
		color: var(--chrome);
	}
	.actions :global(.btn:focus-visible) {
		outline-color: var(--white);
	}
	.plain {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--white);
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 2px;
	}
	.plain:focus-visible {
		outline-color: var(--white);
	}
	/* Small screens: the first sentence only; the rest is still read out. */
	@media (max-width: 719.98px), (max-height: 620px) {
		.more {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	/* ---------- Pause and Skip: one pill, under the sign-in corner ---------- */
	.ctrl {
		position: absolute;
		z-index: 3;
		display: inline-flex;
		align-items: center;
		right: var(--pub-gutter);
		top: 76px; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--reel-navy) 85%, transparent);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--white) 45%, transparent); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.skip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		font-size: var(--t-sm, 14px);
		font-weight: var(--w-semi);
		text-decoration: none;
		color: var(--white);
	}
	.skip:hover {
		color: var(--white);
		background: var(--reel-navy);
	}
	.skip:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 3px;
	}
	.sep {
		width: 1px;
		align-self: stretch;
		margin-block: var(--s-2);
		background: color-mix(in srgb, var(--white) 35%, transparent);
	}
	@media (pointer: coarse) {
		.skip {
			min-height: max(44px, var(--tap));
		}
	}
	.pause {
		--icon-btn: var(--tap);
		display: inline-flex;
	}
	.pause :global(.ib) {
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--white);
	}
	.pause :global(.ib:hover) {
		background: var(--reel-navy);
		color: var(--white);
	}
	.pause :global(.ib:focus-visible) {
		outline-color: var(--white);
	}

	.after:focus {
		outline: none;
	}

	@media (min-width: 1024px) {
		h1 {
			font-size: clamp(
				2.25rem,
				min(4.2vw, 7svh),
				4rem
			); /* raw-ok: clamp tied to viewport height or container width, no --pub step (reported) */
		}
	}
	/* A phone on its side: the words on the left, the letters beside them. */
	@media (orientation: landscape) and (max-height: 500px) {
		.scrim {
			background: linear-gradient(
				90deg,
				color-mix(in srgb, var(--reel-navy) 92%, transparent) 0%,
				color-mix(in srgb, var(--reel-navy) 85%, transparent) 55%,
				color-mix(in srgb, var(--reel-navy) 0%, transparent) 66%
			);
		}
		.body {
			grid-template-columns: minmax(0, 1fr);
			max-width: 56%;
			gap: var(--s-2);
		}
		h1 {
			font-size: var(--t-xl);
		}
	}
	/* ---------- Reduced motion, or GSAP gone: a plain one-screen hero, nothing moving ---------- */
	.reel.is-static {
		height: var(--screen);
	}
	.reel.is-static .knock {
		display: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.reel {
			height: var(--screen);
		}
		.knock {
			display: none;
		}
	}
</style>
