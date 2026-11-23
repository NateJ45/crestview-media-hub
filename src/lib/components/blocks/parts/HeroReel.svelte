<script lang="ts">
	// The cinematic home hero (variant "reel"). A full-screen video (or, without one, the
	// stills as a slow cross-cut reel) opens from a small centre window, the giant words
	// knock the footage through their letters, and on scroll the letters zoom until the
	// footage is full bleed and the real words rise in. GSAP is loaded in onMount only
	// (DESIGN.md "Motion"). Reduced motion: no reveal, zoom or pin, nothing playing until the
	// visitor presses Play, content shown at once. Phones: no pin; the same phases run over a 340svh section
	// with a sticky stage. White text only ever sits on the navy panel or a scrim.
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { splitKnockout } from '#lib/blocks/fan.js';
	import {
		DESKTOP_PHASES,
		PHONE_PHASES,
		fitLines,
		guessWidth,
		PILL_ZONE,
		isBlankHero,
		knockoutLineCount,
		nextRest,
		phaseAt
	} from '#lib/blocks/reel-fit.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import { Button, IconButton } from '#lib/components/ui/index.js';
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
	const canMove = $derived(hasVideo || stills.length > 0);

	// ---- the knockout words, fitted to the hero's real size ----
	let W = $state(1000);
	let H = $state(600);
	let lineCount = $state(3);
	let fitted = $state(false);
	const lines = $derived(splitKnockout(knockout, lineCount).map((l) => l.toUpperCase()));
	// Each line is scaled on its own to fill the width; until it is measured, a guess keeps the
	// first paint (and the server render) close to the final size.
	let measured = $state<number[]>([]);
	const fit = $derived(
		fitLines(
			lines.map((l, i) => measured[i] || guessWidth(l)),
			W,
			H,
			W / H < 1 ? { stretch: { top: 72, bottom: H - PILL_ZONE } } : {}
		)
	);
	let lineEls = $state<SVGTextElement[]>([]);
	let measuring = $state(false);

	// ---- state ----
	let still = $state(false); // reduced motion: static end state
	let paused = $state(false);

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let media = $state<HTMLElement>();
	let video = $state<HTMLVideoElement>();
	let zoomEl = $state<SVGGElement>();
	let navyEl = $state<SVGRectElement>();
	let content = $state<HTMLElement>();
	let h1 = $state<HTMLElement>();
	let ledeEl = $state<HTMLElement>();
	let panelEl = $state<HTMLElement>();
	let scrimEl = $state<HTMLElement>();
	let cueEl = $state<HTMLElement>();

	let activeSnap: number[] = DESKTOP_PHASES.snap;
	let scroller: { start: number; end: number; progress: number } | undefined;
	let resync: (() => void) | undefined;
	let reel: { pause: (at?: number) => unknown; play: () => unknown } | undefined;

	// Measure every line at font-size 100 (the real font, once it has loaded), then let `fit`
	// scale each one to the stage.
	async function measure() {
		if (!stage) return;
		W = stage.clientWidth;
		H = stage.clientHeight;
		lineCount = knockoutLineCount(knockout, W / H < 0.9);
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
	// The Scroll button: smooth-scroll to the next resting point (or past the hero when static).
	function scrollNext() {
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const s = scroller;
		const top = s
			? s.start + nextRest(s.progress, still ? [0, 1] : activeSnap) * (s.end - s.start)
			: (root?.offsetTop ?? 0) + (root?.offsetHeight ?? innerHeight);
		scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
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

		loadMotion()
			.then(async ({ gsap, ScrollTrigger, SplitText }) => {
				if (!alive || !root) return;
				await document.fonts?.ready;
				await measure();
				if (!alive) return;
				const q = gsap.utils.selector(root);

				mm = gsap.matchMedia();
				(mm as ReturnType<typeof gsap.matchMedia>).add(
					{
						desktop: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
						phone: '(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)',
						reduce: '(prefers-reduced-motion: reduce)'
					},
					(ctx) => {
						const { desktop, reduce } = ctx.conditions as Record<string, boolean>;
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
							return () => {
								reel = undefined;
							};
						}
						paused = false;
						video?.play().catch(() => {});

						// Open from the centre window to full bleed.
						if (scrollY < 24) {
							gsap.fromTo(
								stage!,
								{ clipPath: 'inset(42% 46% 42% 46% round 12px)' },
								{ clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 1.6, ease: 'power4.inOut' }
							);
						} else gsap.set(stage!, { clipPath: 'inset(0% 0% 0% 0% round 0px)' });

						// The real content waits, then rises in line by line once the zoom is done.
						let shownNow = false;
						gsap.set(content!, { autoAlpha: 1 });
						gsap.set([ledeEl!, panelEl!], { autoAlpha: 0, y: 24 });
						gsap.set(scrimEl!, { autoAlpha: 0 });
						let lineEls: Element[] = [];
						SplitText.create(h1!, {
							type: 'lines',
							mask: 'lines',
							autoSplit: true,
							onSplit(self) {
								lineEls = self.lines;
								gsap.set(lineEls, { yPercent: shownNow ? 0 : 110 });
							}
						});
						const setShown = (on: boolean, instant = false) => {
							if (on === shownNow) return;
							shownNow = on;
							if (instant) {
								gsap.set(scrimEl!, { autoAlpha: on ? 1 : 0 });
								gsap.set(lineEls, { yPercent: on ? 0 : 110 });
								gsap.set([ledeEl!, panelEl!], { autoAlpha: on ? 1 : 0, y: on ? 0 : 24 });
								return;
							}
							gsap.to(scrimEl!, { autoAlpha: on ? 1 : 0, duration: 0.6, overwrite: 'auto' });
							gsap.to(lineEls, {
								yPercent: on ? 0 : 110,
								duration: on ? 0.9 : 0.4,
								stagger: on ? 0.12 : 0,
								ease: on ? 'power3.out' : 'power2.in',
								overwrite: 'auto'
							});
							gsap.to([ledeEl!, panelEl!], {
								autoAlpha: on ? 1 : 0,
								y: on ? 0 : 24,
								duration: on ? 0.7 : 0.3,
								stagger: on ? 0.12 : 0,
								delay: on ? 0.35 : 0,
								ease: 'power2.out',
								overwrite: 'auto'
							});
						};

						// Scroll: a hold, the letters zoom, the footage is full bleed with nothing over it, then
						// the content rises in (phases in reel-fit.ts). Snapping lands a flick on a resting point.
						const ph = desktop ? DESKTOP_PHASES : PHONE_PHASES;
						activeSnap = ph.snap;
						let cueOn = true;
						// Every visible state follows from the progress alone, so it is right at any scroll position.
						const apply = (progress: number, instant = false) => {
							const p = phaseAt(progress, ph);
							setShown(p.content > 0.3, instant);
							if (p.cue !== cueOn) {
								cueOn = p.cue;
								gsap.to(cueEl!, { autoAlpha: cueOn ? 1 : 0, duration: 0.3, overwrite: 'auto' });
							}
						};
						const tl = gsap.timeline({
							defaults: { ease: 'none' },
							scrollTrigger: {
								trigger: root,
								start: 'top top',
								end: desktop
									? '+=280%'
									: () => `+=${Math.max(1, (root?.offsetHeight ?? 0) - innerHeight)}`,
								pin: desktop,
								pinSpacing: true,
								anticipatePin: 1,
								scrub: 0.8,
								invalidateOnRefresh: true,
								snap: {
									snapTo: ph.snap,
									duration: { min: 0.3, max: 0.8 },
									delay: 0.12,
									ease: 'power2.inOut',
									directional: true
								},
								onUpdate: (self) => apply(self.progress)
							}
						});
						const zoomLen = ph.zoomEnd - ph.zoomStart;
						tl.fromTo(
							zoomEl!,
							{ scale: 1 },
							{
								scale: 16,
								svgOrigin: () => `${W / 2} ${H / 2}`,
								ease: 'power2.in',
								duration: zoomLen
							},
							ph.zoomStart
						)
							.to(navyEl!, { opacity: 0, duration: zoomLen * 0.4 }, ph.zoomStart + zoomLen * 0.6)
							.to(media!, { scale: 1.08, duration: 1 }, 0)
							.to({}, { duration: 0 }, 1);
						scroller = tl.scrollTrigger;
						// Land the scrubbed tweens and the content on the real scroll position at once (a page
						// restored mid-hero, or a scroll reset that has not happened yet), with no scrub lag.
						const jump = () => {
							const st = tl.scrollTrigger;
							if (!st) return;
							st.update();
							tl.progress(st.progress);
							apply(st.progress, true);
						};
						jump();
						resync = () => {
							ScrollTrigger.refresh();
							jump();
						};

						return () => {
							reel = undefined;
							scroller = undefined;
							resync = undefined;
							tl.scrollTrigger?.kill();
							tl.kill();
						};
					}
				);
				// Fonts, window size and orientation change the letters: fit again and re-measure.
				let lastW = W;
				let lastH = H;
				let raf = 0;
				const ro = new ResizeObserver(() => {
					cancelAnimationFrame(raf);
					raf = requestAnimationFrame(() => {
						if (!stage) return;
						const w = stage.clientWidth;
						const h = stage.clientHeight;
						if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
						lastW = w;
						lastH = h;
						measure().then(() => ScrollTrigger.refresh());
					});
				});
				if (stage) ro.observe(stage);
				// Settle, then look again: layout, fonts and the restored scroll are all final by now. The
				// page may also come back from the back/forward cache with its old scroll.
				await tick();
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				if (!alive) return;
				resync?.();
				const onShow = () => resync?.();
				addEventListener('pageshow', onShow);
				// Safety net: a blank hero (no knockout, no words) is never right. Fit and sync again.
				const net = setTimeout(() => {
					if (!alive || !root || still) return;
					const op = (el?: Element | null) => (el ? +getComputedStyle(el).opacity : 1);
					if (isBlankHero(op(root.querySelector('.knock')), op(ledeEl)))
						measure().then(() => resync?.());
				}, 600);
				const prev = mm;
				mm = {
					revert: () => {
						ro.disconnect();
						clearTimeout(net);
						removeEventListener('pageshow', onShow);
						cancelAnimationFrame(raf);
						prev?.revert();
					}
				};
			})
			.catch(() => {
				// No GSAP (blocked or offline): show the finished state, never a half-open one.
				still = true;
			});

		return () => {
			alive = false;
			clearTimeout(warm);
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
									transform="translate({W / 2} {fit[i].baseline}) scale(1 {measuring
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

		<div class="scrim" bind:this={scrimEl} aria-hidden="true"></div>

		<div class="content" bind:this={content}>
			<div class="words">
				<h1 id="{uid}-h" bind:this={h1}>{block.title}</h1>
				<p class="lede" bind:this={ledeEl}>{block.lede}</p>
			</div>
			<div class="panel" bind:this={panelEl}>
				{#if primary}
					<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
				{/if}
				{#if second}
					<a class="plain tap" href={second.href}>{second.label}</a>
				{/if}
			</div>
		</div>

		<button
			type="button"
			class="cue"
			bind:this={cueEl}
			onclick={scrollNext}
			aria-label="Scroll down"
		>
			Scroll
			<span class="roll" aria-hidden="true">
				<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" focusable="false">
					<path
						d="M8 3v10M3.5 8.5 8 13l4.5-4.5"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</span>
		</button>

		<div class="ctrl">
			{#if canMove}
				<span class="pause">
					<IconButton
						icon={paused ? 'resume' : 'pause'}
						label={paused ? 'Play the moving background' : 'Pause the moving background'}
						aria-pressed={paused}
						onclick={toggle}
					/>
				</span>
			{/if}
		</div>
	</div>
</section>

{#if block.jobs !== 'hide'}
	<ReelJobs />
{/if}

<style>
	.reel {
		position: relative;
		height: 100svh;
		min-height: 560px;
		overflow: hidden;
		background: var(--chrome);
		color: var(--side-ink-strong);
		isolation: isolate;
	}
	/* The stage: fills the hero. On phones the hero is taller than the screen and the stage
	   sticks while the zoom runs and the words settle (no GSAP pin). */
	.sticky {
		position: relative;
		height: 100%;
		min-height: 560px;
		overflow: hidden;
	}
	@media (max-width: 1023.98px) and (prefers-reduced-motion: no-preference) {
		.reel:not(.is-static) {
			height: 340svh;
			overflow: visible;
		}
		.reel:not(.is-static) .sticky {
			position: sticky;
			top: 0;
			height: 100svh;
		}
	}

	/* ---------- Media: opens from a small centre window (GSAP animates the clip) ---------- */
	.stage {
		position: absolute;
		inset: 0;
		clip-path: inset(42% 46% 42% 46% round 12px);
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
	.knock {
		z-index: 1;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
	}
	.knock.ready {
		opacity: 1;
	}
	.navy {
		fill: var(--chrome);
	}
	.word {
		font-family: var(--sans);
		font-weight: 900;
		letter-spacing: -0.02em;
		fill: #000;
		dominant-baseline: alphabetic;
	}

	/* ---------- Content: hidden until the zoom is done, then it rises in ---------- */
	.scrim {
		position: absolute;
		inset: 0;
		visibility: hidden;
		pointer-events: none;
		background: linear-gradient(
			0deg,
			rgba(2, 22, 60, 0.95) 0%,
			rgba(2, 22, 60, 0.9) 55%,
			rgba(2, 22, 60, 0.55) 80%,
			rgba(2, 22, 60, 0) 100%
		);
	}
	.content {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: var(--s-5);
		/* Clear of the floating nav pill that sits at the bottom centre of the screen. */
		padding: 120px var(--public-pad) calc(var(--dock-clear, 100px) + var(--s-3));
		visibility: hidden;
	}
	.words {
		display: grid;
		gap: var(--s-4);
		max-width: 46rem;
	}
	h1 {
		margin: 0;
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2.5rem, min(7vw, 11svh), 6rem);
		line-height: 1.04;
		letter-spacing: -0.015em;
		color: #fff;
		text-wrap: balance;
	}
	.lede {
		margin: 0;
		max-width: 38rem;
		font-size: clamp(1.0625rem, 1.5vw, 1.4rem);
		line-height: 1.45;
		color: #fff;
	}
	.panel {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		width: min(100%, 360px);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--chrome);
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.2);
	}
	.panel :global(.btn.primary) {
		background: #ffffff;
		color: #032868;
	}
	.plain {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: #fff;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 2px;
	}
	.plain:focus-visible {
		outline-color: #fff;
	}

	/* ---------- Pause button and scroll cue ---------- */
	.ctrl {
		position: absolute;
		z-index: 3;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		right: var(--public-pad);
		top: 76px;
	}
	/* The Scroll pill: bottom centre, just above the floating Dock. */
	.cue {
		position: absolute;
		z-index: 3;
		left: 0;
		right: 0;
		margin-inline: auto;
		width: fit-content;
		bottom: calc(var(--dock-h, 64px) + 24px);
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		padding: 0 var(--s-4);
		border: 0;
		border-radius: 999px;
		font: inherit;
		font-size: var(--t-sm, 14px);
		font-weight: 600;
		color: #fff;
		background: rgba(2, 22, 60, 0.7);
		-webkit-backdrop-filter: blur(10px);
		backdrop-filter: blur(10px);
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
		cursor: pointer;
		transition: background-color var(--dur-fast, 150ms) var(--ease-in-out, ease);
	}
	.cue:hover {
		background: rgba(2, 22, 60, 0.92);
	}
	.cue:focus-visible {
		outline: 3px solid #fff;
		outline-offset: 3px;
	}
	.roll {
		display: inline-flex;
		align-items: center;
	}
	.arrow {
		display: block;
		animation: roll 1.8s var(--ease-in-out, ease-in-out) infinite;
	}
	.pause {
		--icon-btn: var(--tap);
		display: inline-flex;
	}
	.pause :global(.ib) {
		border-radius: 999px;
		background: rgba(2, 22, 60, 0.85);
		color: #fff;
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.45);
	}
	.pause :global(.ib:hover) {
		background: rgba(2, 22, 60, 1);
		color: #fff;
	}
	.pause :global(.ib:focus-visible) {
		outline-color: #fff;
	}

	@media (min-width: 1024px) {
		.scrim {
			background:
				linear-gradient(
					90deg,
					rgba(2, 22, 60, 0.9) 0%,
					rgba(2, 22, 60, 0.72) 55%,
					rgba(2, 22, 60, 0) 92%
				),
				linear-gradient(0deg, rgba(2, 22, 60, 0.7) 0%, rgba(2, 22, 60, 0) 45%);
		}
		.content {
			justify-content: center;
			padding-bottom: calc(var(--s-6) + 76px);
		}
		.panel {
			margin-top: var(--s-4);
		}
		.ctrl {
			top: auto;
			bottom: var(--s-6);
		}
	}
	/* Rolls down 6px and fades, jumps back above and returns. */
	@keyframes roll {
		0% {
			transform: translateY(-6px);
			opacity: 0;
		}
		25% {
			transform: translateY(0);
			opacity: 1;
		}
		60% {
			transform: translateY(0);
			opacity: 1;
		}
		85%,
		100% {
			transform: translateY(6px);
			opacity: 0;
		}
	}

	/* ---------- Reduced motion, or GSAP gone: the finished state, nothing moving ---------- */
	.reel.is-static .stage {
		clip-path: none;
	}
	.reel.is-static .knock {
		display: none;
	}
	.reel.is-static .content,
	.reel.is-static .scrim {
		visibility: visible;
	}
	.reel.is-static .arrow {
		animation: none;
	}
	@media (max-width: 1023.98px) {
		.reel.is-static .cue {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.stage {
			clip-path: none;
		}
		.knock {
			display: none;
		}
		.content,
		.scrim {
			visibility: visible;
		}
		.arrow {
			animation: none;
		}
	}
	@media (max-width: 1023.98px) and (prefers-reduced-motion: reduce) {
		.cue {
			display: none;
		}
	}
</style>
