<script lang="ts">
	// The cinematic home hero (variant "reel"). A full-screen video (or, without one, the
	// stills as a slow cross-cut reel) opens from a small centre window, the giant words
	// knock the footage through their letters, and on scroll the letters zoom until the
	// footage is full bleed and the real words rise in. GSAP is loaded in onMount only
	// (DESIGN.md "Motion"). Reduced motion: no reveal, zoom or pin, nothing playing until the
	// visitor presses Play, content shown at once. Phones: no pin; the zoom runs over the first
	// 60% of the hero's own scroll. White text only ever sits on the navy panel or a scrim.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { splitKnockout } from '#lib/blocks/fan.js';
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
	let fs = $state(100);
	let lineCount = $state(2);
	let fitted = $state(false);
	const lines = $derived(splitKnockout(knockout, lineCount));

	// ---- state ----
	let still = $state(false); // reduced motion: static end state
	let paused = $state(false);

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let media = $state<HTMLElement>();
	let video = $state<HTMLVideoElement>();
	let textEl = $state<SVGTextElement>();
	let zoomEl = $state<SVGGElement>();
	let navyEl = $state<SVGRectElement>();
	let content = $state<HTMLElement>();
	let h1 = $state<HTMLElement>();
	let ledeEl = $state<HTMLElement>();
	let panelEl = $state<HTMLElement>();
	let scrimEl = $state<HTMLElement>();
	let cueEl = $state<HTMLElement>();

	let reel: { pause: (at?: number) => unknown; play: () => unknown } | undefined;

	async function fit() {
		if (!stage) return;
		W = stage.clientWidth;
		H = stage.clientHeight;
		lineCount = W / H < 0.9 ? 3 : 2;
		fs = 100;
		await tick();
		const bw = textEl?.getBBox().width ?? 0;
		if (!bw) return;
		fs = Math.min((100 * W * 0.9) / bw, (H * 0.6) / (lines.length * 0.92));
		fitted = true;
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
				await fit();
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
						const setShown = (on: boolean) => {
							if (on === shownNow) return;
							shownNow = on;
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

						// Scroll: the letters zoom, the navy fades, the footage is full bleed.
						const tl = gsap.timeline({
							defaults: { ease: 'none' },
							scrollTrigger: {
								trigger: root,
								start: 'top top',
								end: desktop
									? '+=100%'
									: () => `+=${Math.max(1, (root?.offsetHeight ?? 0) - innerHeight) * 0.45}`,
								pin: desktop,
								pinSpacing: true,
								anticipatePin: 1,
								scrub: 0.6,
								invalidateOnRefresh: true,
								onUpdate: (self) => setShown(self.progress > (desktop ? 0.8 : 0.95))
							}
						});
						tl.fromTo(
							zoomEl!,
							{ scale: 1 },
							{ scale: 14, svgOrigin: `${W / 2} ${H / 2}`, ease: 'power2.in', duration: 0.85 },
							0
						)
							.to(navyEl!, { opacity: 0, duration: 0.3 }, 0.55)
							.to(media!, { scale: 1.08, duration: 1 }, 0)
							.to(cueEl!, { opacity: 0, duration: 0.08 }, 0)
							.to({}, { duration: 0.15 }, 0.85);

						return () => {
							reel = undefined;
						};
					}
				);
				// Fonts, window size and orientation change the letters: fit again and re-measure.
				let lastW = W;
				const ro = new ResizeObserver(() => {
					if (!stage || Math.abs(stage.clientWidth - lastW) < 2) return;
					lastW = stage.clientWidth;
					fit().then(() => ScrollTrigger.refresh());
				});
				if (stage) ro.observe(stage);
				const prev = mm;
				mm = {
					revert: () => {
						ro.disconnect();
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

<svelte:head>
	<!-- Without scripts nothing can open the hero: show it finished. -->
	{@html '<noscript><style>.reel .stage{clip-path:none!important}.reel .knock{display:none!important}.reel{height:100svh!important;overflow:hidden!important}.reel .sticky{position:relative!important;height:100%!important}.reel .content,.reel .scrim{visibility:visible!important}.reel .scrim{opacity:1!important}</style></noscript>'}
</svelte:head>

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
							<text bind:this={textEl} class="word" font-size={fs} text-anchor="middle">
								{#each lines as line, i (i)}
									<tspan x={W / 2} y={H / 2 + (i - (lines.length - 1) / 2) * fs * 0.92}>
										{line.toUpperCase()}
									</tspan>
								{/each}
							</text>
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

		<div class="ctrl">
			<span class="cue" bind:this={cueEl} aria-hidden="true">
				Scroll
				<span class="roll"><span class="arrow">↓</span></span>
			</span>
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
			height: 180svh;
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
		font-weight: 800;
		letter-spacing: -0.02em;
		fill: #000;
		dominant-baseline: central;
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
		padding: 120px var(--public-pad) calc(var(--s-6) + 76px);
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
	.cue {
		display: none;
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
		.cue {
			display: inline-flex;
			align-items: center;
			gap: var(--s-2);
			font-size: var(--t-sm, 14px);
			font-weight: 700;
			letter-spacing: 0.08em;
			text-transform: uppercase;
			color: #fff;
			padding: var(--s-2) var(--s-3);
			border-radius: 999px;
			background: rgba(2, 22, 60, 0.85);
		}
		.roll {
			display: inline-block;
			height: 1.1em;
			overflow: hidden;
		}
		.arrow {
			display: block;
			animation: roll 1.6s var(--ease-in-out) infinite;
		}
	}
	@keyframes roll {
		0% {
			transform: translateY(-100%);
		}
		60%,
		100% {
			transform: translateY(100%);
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
	.reel.is-static .cue {
		display: none;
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
		.cue {
			display: none;
		}
		.arrow {
			animation: none;
		}
	}
</style>
