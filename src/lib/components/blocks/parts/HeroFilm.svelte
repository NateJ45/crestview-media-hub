<script lang="ts">
	// The home hero (variant "film"): one screen of film, edge to edge, with the words bottom
	// left. The headline, the line under it and the buttons are plain server-rendered HTML, never
	// hidden or waiting on a script. No pin, no snap, no runway: on scroll the film only settles
	// (scale 1 to 0.96, a rounded edge) as the next section rises. GSAP is loaded in onMount
	// only (DESIGN.md "Motion"); if it fails nothing breaks. The video is muted and loops; it does
	// not autoplay under reduced motion or Save-Data (the poster and a Play button stay), and it
	// pauses whenever the hero is off screen.
	//
	// The opening (DESIGN.md "Film hero opening"): on the first visit of a session the film is seen
	// through a short rounded window that opens to the full screen, then the headline lines rise
	// and the lede and buttons fade up. Everything is in the server render and painted as usual
	// (the poster stays the LCP); the opening starts in onMount, so it begins a frame after
	// hydration. Reduced motion, a repeat visit, back or forward, a scrolled load and an anchor
	// load get no opening at all; if GSAP fails, a timeout puts everything back.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { splitLede } from '#lib/blocks/reel-fit.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import { LINE_RISE, LINE_SPLIT } from '#lib/components/public/scroll-reveal.js';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import { photos, photoSrc, photoSrcset } from '#lib/content/photos.js';
	import { PUBLIC_TEAMS, TEAM_INFO } from '#lib/content/teams.js';
	import '../../public/round-edge.css';

	const OPEN_KEY = 'hub-film-open';
	// The window the film is first seen through: about 16% of the screen tall, a little above centre.
	const WINDOW = 'inset(38% 6% 46% 6% round 28px)';

	let { block }: { block: HeroBlock } = $props();
	const uid = $props.id();

	const wide = $derived(pickVideo(block.video, page.data.libraryVideos));
	const tall = $derived(pickVideo(block.videoTall, page.data.libraryVideos));
	// The team strip (chapters: 'teams'): three names along the foot. With all three team clips ready
	// the film plays in three chapters (AV, Creative, Worship) and the names are buttons; otherwise it
	// is today's single film (or just the still) and the names are plain links to the team pages.
	const strip = $derived(block.chapters === 'teams');
	const chapterClips = $derived([
		pickVideo(block.chapterAv, page.data.libraryVideos),
		pickVideo(block.chapterCreative, page.data.libraryVideos),
		pickVideo(block.chapterWorship, page.data.libraryVideos)
	]);
	const chapterReady = $derived(strip && chapterClips.every((c) => c !== null));
	const hasVideo = $derived(chapterReady || !!(wide ?? tall));
	// The still: the block's own photo, else the hub's first approved still.
	const still = $derived(
		resolvePhoto(block.photo, page.data.libraryPhotos) ??
			resolvePhoto(`media:${photos.hero.stem}`, page.data.libraryPhotos)
	);
	// The poster is drawn only when there is no still: the still already sits under the video (the
	// LCP), and a second big picture at high priority on the first screen only slowed it down
	// (docs/PERFORMANCE.md "Public pages, 2026-12-05"). Before the first frame the video is see-through.
	const lead = $derived(wide ?? tall);
	const poster = $derived(lead?.poster ?? (still ? photoSrc(still, 1200) : undefined));
	const primary = $derived(block.buttons[0]);
	const second = $derived(block.buttons[1]);
	const lede = $derived(splitLede(block.lede));

	let wrap = $state<HTMLElement>();
	let dim = $state<HTMLElement>();
	let root = $state<HTMLElement>();
	let media = $state<HTMLElement>();
	let scrim = $state<HTMLElement>();
	let h1 = $state<HTMLElement>();
	let ledeEl = $state<HTMLElement>();
	let actionsEl = $state<HTMLElement>();
	let video = $state<HTMLVideoElement>();
	let active = $state(0); // the playing chapter
	let progress = $state(0); // 0 to 1 through the playing chapter
	let pointed = false; // a team in the strip is pointed at or focused: its chapter stays on
	let paused = $state(false); // the visitor's choice (or reduced motion / Save-Data): stays paused
	let onScreen = true;

	function sync() {
		if (!video) return;
		if (paused || !onScreen) video.pause();
		else video.play().catch(() => {});
	}
	function toggle() {
		paused = !paused;
		sync();
	}
	// Jump to a chapter: swap the clip, start it unless the visitor paused (or reduced motion /
	// Save-Data holds it paused: then nothing plays and nothing advances).
	function pick(i: number) {
		const n = (i + PUBLIC_TEAMS.length) % PUBLIC_TEAMS.length;
		active = n;
		progress = 0;
		const clip = chapterClips[n];
		if (video && clip) {
			video.src = clip.src;
			video.load();
			sync();
		}
	}
	const onEnded = () => pick(pointed ? active : active + 1);
	// Pointing at or focusing a team shows its chapter; the click itself goes to the team's page.
	// Not while the film is paused (by the visitor, reduced motion or Save-Data): no clip is fetched
	// and the picture on screen stays.
	function point(i: number) {
		pointed = true;
		if (chapterReady && !paused && active !== i) pick(i);
	}
	const unpoint = () => (pointed = false);
	// A chapter ends after CHAPTER_MAX seconds (the library clips run about half a minute each), or
	// when its clip ends if that is sooner.
	const CHAPTER_MAX = 12;
	const onTime = () => {
		if (!video || !(video.duration > 0)) return;
		const len = Math.min(video.duration, CHAPTER_MAX);
		progress = Math.min(1, video.currentTime / len);
		if (video.currentTime >= len) onEnded();
	};

	onMount(() => {
		let alive = true;
		let mm: { revert: () => void } | undefined;
		let io: IntersectionObserver | undefined;

		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce || nav.connection?.saveData) paused = true;

		if (root && video) {
			io = new IntersectionObserver(
				(entries) => {
					onScreen = entries.some((e) => e.isIntersecting);
					sync();
				},
				{ threshold: 0.1 }
			);
			io.observe(root);
		}
		sync();

		// Should the opening play? app.html decided before first paint (once per session, never
		// on back or forward, a scrolled load or an anchor load) and left `hero-open` on <html>,
		// whose CSS below already holds the window. Here we only check it still holds, take the
		// same state inline, then drop the class: nothing changes on screen.
		const html = document.documentElement;
		let opening = false;
		if (!reduce && root && media && h1 && ledeEl && actionsEl && scrim) {
			try {
				opening = html.classList.contains('hero-open') && scrollY < 4 && !location.hash;
				if (opening) sessionStorage.setItem(OPEN_KEY, '1');
			} catch {
				opening = false;
			}
		}
		const held = [h1, ledeEl, actionsEl];
		const clearHold = () => {
			media?.style.removeProperty('clip-path');
			scrim?.style.removeProperty('opacity');
			for (const el of held) el?.style.removeProperty('opacity');
		};
		let started = false;
		let failsafe: ReturnType<typeof setTimeout> | undefined;
		if (opening && media && scrim) {
			media.style.clipPath = WINDOW;
			scrim.style.opacity = '0';
			for (const el of held) if (el) el.style.opacity = '0';
			failsafe = setTimeout(() => {
				if (!started) clearHold();
			}, 3000);
		}
		html.classList.remove('hero-open');

		// The settle: a scrubbed scale and radius over the first 60% of the scroll out.
		if (!reduce) {
			loadMotion()
				.then(({ gsap, SplitText }) => {
					if (!alive || !root || !media) return;
					const el = root;
					const target = media;
					const radius = getComputedStyle(el).getPropertyValue('--r-xl').trim() || '28px';
					const m = gsap.matchMedia();
					mm = m;
					m.add('(prefers-reduced-motion: no-preference)', () => {
						// The hand-off to "why": the film dims a little as the next section rises over it.
						if (dim && wrap) {
							gsap.to(dim, {
								opacity: 0.5,
								ease: 'none',
								scrollTrigger: {
									trigger: wrap,
									start: 'top top',
									end: () => `+=${Math.round(el.offsetHeight)}`,
									scrub: true,
									invalidateOnRefresh: true
								}
							});
						}
						if (opening && !started) {
							started = true;
							const split = SplitText.create(h1!, { ...LINE_SPLIT });
							const fills = target.querySelectorAll('.fill');
							const tl = gsap.timeline({
								defaults: { ease: 'power3.out' },
								onComplete: () => {
									split.revert();
									gsap.set([target, h1, ledeEl, actionsEl, scrim], {
										clearProps: 'clipPath,opacity,y'
									});
									gsap.set(fills, { clearProps: 'scale' });
								}
							});
							gsap.set(held, { opacity: 1 });
							gsap.set(split.lines, { yPercent: LINE_RISE.yPercent });
							gsap.set([ledeEl, actionsEl], { opacity: 0, y: 14 });
							tl.fromTo(
								target,
								{ clipPath: WINDOW },
								{ clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 0.9, ease: 'expo.inOut' },
								0
							)
								.fromTo(fills, { scale: 1.06 }, { scale: 1, duration: 0.9, ease: 'expo.inOut' }, 0)
								.to(scrim!, { opacity: 1, duration: 0.7, ease: 'none' }, 0.2)
								.to(split.lines, { yPercent: 0, duration: 0.55, stagger: 0.06 }, 0.7)
								.to([ledeEl, actionsEl], { opacity: 1, y: 0, duration: 0.4, stagger: 0.05 }, 0.95);
							// Any move by the visitor finishes it at once; nothing blocks input.
							const skip = () => tl.progress(1);
							addEventListener('scroll', skip, { once: true, passive: true });
							addEventListener('wheel', skip, { once: true, passive: true });
							addEventListener('touchstart', skip, { once: true, passive: true });
							addEventListener('keydown', skip, { once: true });
							return () => {
								removeEventListener('scroll', skip);
								removeEventListener('wheel', skip);
								removeEventListener('touchstart', skip);
								removeEventListener('keydown', skip);
								tl.kill();
								split.revert();
							};
						}

						gsap.fromTo(
							target,
							{ scale: 1, borderRadius: '0px' },
							{
								scale: 0.96,
								borderRadius: radius,
								ease: 'none',
								scrollTrigger: {
									trigger: wrap ?? el,
									start: 'top top',
									end: () => `+=${Math.round(el.offsetHeight * 0.6)}`,
									scrub: true,
									invalidateOnRefresh: true
								}
							}
						);
					});
				})
				.catch(() => clearHold());
		}

		return () => {
			alive = false;
			clearTimeout(failsafe);
			io?.disconnect();
			mm?.revert();
		};
	});

	// A full-screen poster at up to 2 device pixels (poster.ts POSTER_DPR): on a 3x screen the
	// browser is told the picture is two thirds of the width, so it takes the 800 copy, not the JPEG.
	const posterSizes = '(min-resolution: 2.5dppx) 67vw, 100vw';
</script>

<div class="film-wrap" id={block.id} bind:this={wrap}>
	<section class="film" bind:this={root} aria-labelledby="{uid}-h">
		<div class="media" bind:this={media} aria-hidden="true">
			{#if still}
				<img
					class="fill"
					src={photoSrc(still, 1200)}
					srcset={photoSrcset(still)}
					sizes="100vw"
					alt=""
					width={still.width}
					height={still.height}
					fetchpriority="high"
					decoding="async"
					style:object-position={still.position}
				/>
			{:else if lead?.posterSet}
				<!-- No still: the poster as a picture (sized by the browser: posters' small WebP
				     copies, 2026-12-11), the portrait film's own on a tall screen. `posterSizes` counts
				     device pixels only up to 2, as poster.ts does. -->
				<picture>
					{#if wide && tall?.posterSet}
						<source media="(orientation: portrait)" srcset={tall.posterSet} sizes={posterSizes} />
					{/if}
					<img
						class="fill"
						src={lead.poster}
						srcset={lead.posterSet}
						sizes={posterSizes}
						alt=""
						width={lead.width}
						height={lead.height}
						fetchpriority="high"
						decoding="async"
						style:object-position={lead.objectPosition}
					/>
				</picture>
			{/if}
			{#if chapterReady}
				<video
					class="fill"
					bind:this={video}
					src={chapterClips[0]!.src}
					muted
					playsinline
					preload="metadata"
					tabindex="-1"
					onended={onEnded}
					ontimeupdate={onTime}
				></video>
			{:else if hasVideo}
				<video
					class="fill"
					bind:this={video}
					muted
					playsinline
					loop
					preload="metadata"
					poster={still || lead?.posterSet ? undefined : poster}
					tabindex="-1"
				>
					{#if wide && tall}
						<source media="(orientation: portrait)" src={tall.src} type="video/mp4" />
					{/if}
					<source src={(wide ?? tall)!.src} type="video/mp4" />
				</video>
			{/if}
		</div>

		<div class="content" class:strips={strip}>
			<div class="scrim" bind:this={scrim} aria-hidden="true"></div>
			<div class="words">
				<h1 id="{uid}-h" class="pub-display-1" bind:this={h1}>{block.title}</h1>
				<p class="lede" bind:this={ledeEl}>
					{lede[0]}
					{#if lede[1]}<span class="more">{lede[1]}</span>{/if}
				</p>
			</div>
			<div class="actions" bind:this={actionsEl}>
				{#if primary}
					<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
				{/if}
				{#if second}
					<a class="plain tap" href={second.href}>{second.label}</a>
				{/if}
				{#if hasVideo}
					<span class="pause">
						<IconButton
							icon={paused ? 'resume' : 'pause'}
							label={paused ? 'Play the film' : 'Pause the film'}
							aria-pressed={paused}
							onclick={toggle}
						/>
					</span>
				{/if}
			</div>
			{#if strip}
				<nav class="strip" aria-label="The three teams">
					<ul role="list">
						{#each PUBLIC_TEAMS as team, i (team)}
							{@const info = TEAM_INFO[team]}
							<li
								class="chapter"
								class:on={chapterReady && active === i}
								style:--tone="var(--{info.tone})"
							>
								<a
									class="team"
									href={info.path}
									onpointerenter={() => point(i)}
									onpointerleave={unpoint}
									onfocus={() => point(i)}
									onblur={unpoint}
								>
									<span class="rule" aria-hidden="true">
										<span
											class="fillbar"
											style:transform="scaleX({chapterReady && active === i ? progress : 0})"
										></span>
									</span>
									<span class="name"><span class="dot" aria-hidden="true"></span>{info.name}</span>
									<span class="does">{info.short}</span>
									<span class="arrow" aria-hidden="true">
										<Icon name="arrow-right" size={18} />
									</span>
								</a>
							</li>
						{/each}
					</ul>
				</nav>
			{/if}
		</div>
		<div class="dim" bind:this={dim} aria-hidden="true"></div>
	</section>
</div>

<style>
	.film {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		/* At least a screen, never a fixed one: Large text on a small phone grows it instead of cutting it. */
		min-height: max(100svh, 560px);
		overflow: hidden;
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		isolation: isolate;
	}
	/* The hand-off to "why" (DESIGN.md "Rounded hand-offs between sections"): with script and motion,
	   the film sticks to the top for the last 40svh of its leave while the next section rises over
	   it (that section is pulled up by the same amount and sits above). All CSS from first paint. */
	.film-wrap {
		--hand: 40svh;
	}
	:global(html.js:not(.calm)) .film-wrap::after {
		content: '';
		display: block;
		height: var(--hand);
	}
	:global(html.js:not(.calm)) .film {
		position: sticky;
		top: 0;
	}
	:global(html.js:not(.calm)) .film-wrap + :global(.page-wrap) {
		position: relative;
		z-index: 1;
		margin-top: calc(-1 * 40svh);
	}
	/* A plain section after the film (the Creative gallery, not home's own dark "why" band) has no
	   band of its own, so it would slide over the film with see-through gaps and dark words on the
	   picture. It rises as a page-coloured sheet instead, top corners rounded like the other
	   hand-offs (round-edge.css keyframes; square where view timelines are unsupported). */
	:global(html.js:not(.calm)) .film-wrap + :global(.page-wrap[data-rhythm='sections']) {
		background: var(--pub-paper);
	}
	@supports (animation-timeline: view()) {
		:global(html.js:not(.calm)) .film-wrap + :global(.page-wrap[data-rhythm='sections']) {
			animation: edge-top 1ms linear both;
			animation-timeline: view();
			animation-range: cover 0px cover 100svh;
		}
	}
	.dim {
		position: absolute;
		inset: 0;
		z-index: 3;
		background: var(--pub-stage);
		opacity: 0;
		pointer-events: none;
	}
	.media {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		transform-origin: 50% 50%;
		will-change: transform;
	}
	.fill {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* Dark from the bottom up behind the words, clear at the top; a light one behind the corners. */
	/* The opening, from first paint: app.html puts `hero-open` on <html> (script on, motion allowed,
	   first visit of the session, top of the page); the film starts in the window and the words
	   wait. The component takes the same state inline and removes the class. */
	:global(html.js:not(.calm).hero-open) .media {
		clip-path: inset(38% 6% 46% 6% round 28px);
	}
	:global(html.js:not(.calm).hero-open) .scrim,
	:global(html.js:not(.calm).hero-open) h1,
	:global(html.js:not(.calm).hero-open) .lede,
	:global(html.js:not(.calm).hero-open) .actions {
		opacity: 0;
	}
	/* A light band behind the corners. */
	.film::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		z-index: 1;
		height: calc(var(--topline-h) + 48px);
		pointer-events: none;
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--pub-stage) 60%, transparent) 0,
			transparent
		);
	}
	/* The veil is as tall as the words, not a share of the screen, so the headline keeps its contrast
	   on any phone, at Large text and over a white frame (measured: 3:1 at worst for the headline,
	   4.5:1 for the rest). It fades out in the space above the first line. */
	.scrim {
		--veil-in: linear-gradient(
			180deg,
			transparent 0,
			#000 calc(var(--topline-h) + var(--s-6) - var(--s-2))
		); /* raw-ok: a mask, black is "show" */
		position: absolute;
		inset: 0 calc(50% - 50vw);
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(
			0deg,
			color-mix(in srgb, var(--pub-stage) 94%, transparent) 0,
			color-mix(in srgb, var(--pub-stage) 84%, transparent) 45%,
			color-mix(in srgb, var(--pub-stage) 60%, transparent) 100%
		);
		-webkit-mask-image: var(--veil-in);
		mask-image: var(--veil-in);
	}
	.content {
		position: relative;
		z-index: 2;
		display: grid;
		gap: var(--s-5);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--s-6)) var(--pub-gutter) var(--dock-clear);
	}
	.words {
		display: grid;
		gap: var(--s-4);
	}
	h1 {
		max-width: 12em;
		color: var(--pub-on-stage);
	}
	.lede {
		margin: 0;
		max-width: 34em;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-on-stage);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-5);
	}
	.actions :global(.btn.primary) {
		background: var(--white);
		color: var(--pub-stage);
	}
	.actions :global(.btn:focus-visible),
	.plain:focus-visible,
	.pause :global(.ib:focus-visible) {
		outline-color: var(--pub-on-stage);
	}
	.plain {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--pub-on-stage);
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 2px;
	}
	.pause {
		--icon-btn: max(44px, var(--tap));
		display: inline-flex;
		margin-inline-start: auto;
	}
	.pause :global(.ib) {
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--pub-on-stage);
		box-shadow: 0 0 0 var(--ring-w-1) var(--pub-quiet-on-stage);
	}
	.pause :global(.ib:hover) {
		background: color-mix(in srgb, var(--pub-stage) 70%, transparent);
		color: var(--pub-on-stage);
	}

	/* The team strip: three links to the team pages, each a name and what the team does under a
	   hairline that fills while its chapter plays. Colour sits beside a word, never alone. */
	.strip ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.team {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 6fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: calc(var(--tap) + var(--s-1));
		padding-block: var(--s-2);
		color: var(--pub-on-stage);
		text-decoration: none;
	}
	.team:focus-visible {
		outline: var(--ring-w-2, 2px) solid var(--pub-on-stage);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight, 1.2);
	}
	.does {
		font-size: var(--t-sm);
		line-height: var(--lh-tight, 1.2);
		color: var(--pub-quiet-on-stage);
	}
	.arrow {
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.dot {
		flex: none;
		width: 10px; /* raw-ok: a colour chip */
		height: 10px; /* raw-ok: a colour chip */
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--tone) 72%, var(--white));
	}
	.rule {
		position: absolute;
		inset: 0 0 auto;
		height: 2px; /* raw-ok: a hairline progress rule */
		overflow: hidden;
		background: color-mix(in srgb, var(--pub-on-stage) 28%, transparent);
	}
	.fillbar {
		position: absolute;
		inset: 0;
		background: color-mix(in srgb, var(--tone) 72%, var(--white));
		transform-origin: 0 50%;
		transform: scaleX(0);
	}
	.chapter.on .does {
		color: var(--pub-on-stage);
	}
	@media (hover: hover) {
		.team:hover .arrow {
			transform: translateX(var(--s-1));
		}
		.team:hover .does {
			color: var(--pub-on-stage);
		}
	}
	/* Side by side: the name and its arrow on one line, the words under it. */
	@media (min-width: 720px) {
		.strip ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-5);
		}
		.team {
			grid-template-columns: minmax(0, 1fr) auto;
			align-content: start;
			padding-block: var(--s-4) var(--s-2);
		}
		.name {
			font-size: var(--t-md);
		}
		.does {
			grid-row: 2;
			grid-column: 1 / -1;
		}
	}

	/* Phones: the first sentence only (the rest is still read out); the button is full width and
	   the link and Pause share the line below. */
	@media (max-width: 719.98px) {
		.more {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.actions :global(.btn.primary) {
			flex: 1 0 100%;
			justify-content: center;
		}
		/* No second link: Pause sits at the end of the button's own row, never alone on a line
		   of its own under it. */
		.actions:not(:has(.plain)) {
			flex-wrap: nowrap;
			gap: var(--s-3);
		}
		.actions:not(:has(.plain)) :global(.btn.primary) {
			flex: 1 1 0;
			min-width: 0;
		}
	}
	@media (min-width: 1024px) {
		.content {
			gap: var(--s-6);
		}
		.lede {
			max-width: 30em;
		}
		/* With the strip the words are a tall left column, so the veil comes from the left and the
		   right of the picture stays clear. */
		.strips .scrim {
			background:
				linear-gradient(
					0deg,
					color-mix(in srgb, var(--pub-stage) 92%, transparent) 0,
					color-mix(in srgb, var(--pub-stage) 74%, transparent) 28%,
					transparent 56%
				),
				linear-gradient(
					90deg,
					color-mix(in srgb, var(--pub-stage) 84%, transparent) 0,
					color-mix(in srgb, var(--pub-stage) 74%, transparent) 42%,
					color-mix(in srgb, var(--pub-stage) 62%, transparent) 56%,
					color-mix(in srgb, var(--pub-stage) 14%, transparent) 78%,
					transparent 92%
				);
		}
	}
</style>
