<script lang="ts">
	// The moments showcase (home), polished 2026-11-29: one band on navy with a proper heading,
	// ONE large lead picture and two big supporting ones, instead of a mosaic of small tiles.
	// Only public-ready library items draw (resolveMoments); fewer than three leaves the job's
	// drawn panel in the gap, never wording. Stills only (a clip shows its poster), so nothing
	// plays or needs a control. Fewer than MIN_STAGE items are topped up with the approved
	// photos. DESIGN.md "Public pages and blocks", "Moments band".
	// The "strip" layout (redesign 2026-11-30) is a full-bleed row of large 4:5 tiles, photos and
	// clips; a clip plays only while centred (play-in-view). DESIGN.md "Moments layout strip".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { nearestTile } from '#lib/blocks/gallery.js';
	import {
		fallbackMoments,
		galleryMoments,
		litTile,
		planMoments,
		resolveMoments,
		stripDrift,
		stripFocus,
		stripMoments,
		stripTilt,
		type Moment
	} from '#lib/blocks/moments.js';
	import type { MomentsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import MomentsGallery from './parts/MomentsGallery.svelte';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import { createClipController } from '#lib/components/public/play-in-view.js';
	import { photos } from '#lib/content/photos.js';
	import { reveal } from '#lib/motion.js';

	// `joined` (gallery only): the next band is the same tint and carries on from this one.
	let { block, joined = false }: { block: MomentsBlock; joined?: boolean } = $props();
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

	// Strip layout.
	const strip = $derived(block.layout === 'strip' ? stripMoments(plan.moments) : []);
	const clips = createClipController();
	let root = $state<HTMLElement>();
	let row = $state<HTMLElement>();
	let track = $state<HTMLElement>();
	let ready = $state(false); // set once scripts run: dimming and the Play buttons wait for it
	let current = $state(0);
	let lit = $state(0);
	let playing = $state<Record<number, boolean>>({});
	let frame = 0;

	function measure() {
		frame = 0;
		if (!row || !track || !track.children.length) return;
		const kids = [...track.children] as HTMLElement[];
		const first = kids[0].offsetLeft;
		current = nearestTile(
			kids.map((k) => k.offsetLeft - first),
			row.scrollLeft
		);
		const mid = row.scrollLeft + row.clientWidth / 2;
		lit = litTile(
			kids.map((k) => k.offsetLeft + k.offsetWidth / 2),
			mid
		);
		clips.evaluate();
		focus();
	}
	// The centred tile straightens and comes to full opacity (transform and opacity only, set
	// as two custom properties per tile). Uses the drawn position, so the drift counts too.
	// Reduced motion never sets them: tiles keep their fixed tilt at full opacity.
	let live = false;
	function focus() {
		if (!live || !row || !track) return;
		const box = row.getBoundingClientRect();
		const mid = box.left + box.width / 2;
		for (const k of track.children as HTMLCollectionOf<HTMLElement>) {
			const r = k.getBoundingClientRect();
			const f = stripFocus(r.left + r.width / 2, mid, r.width);
			k.style.setProperty('--k', f.toFixed(3));
			k.style.setProperty('--o', (0.7 + 0.3 * f).toFixed(3));
		}
	}
	function onScroll() {
		if (!frame) frame = requestAnimationFrame(measure);
	}
	function scrollRow(by: -1 | 1) {
		if (!row || !track) return;
		const kids = [...track.children] as HTMLElement[];
		measure();
		const to = Math.max(0, Math.min(kids.length - 1, current + by));
		const left = kids[to].offsetLeft - kids[0].offsetLeft;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' });
	}
	function onKey(e: KeyboardEvent) {
		if (e.target !== row) return; // a button inside keeps its own keys
		if (e.key === 'ArrowRight') scrollRow(1);
		else if (e.key === 'ArrowLeft') scrollRow(-1);
		else return;
		e.preventDefault();
	}

	onMount(() => {
		ready = true;
		measure();
		let alive = true;
		let mm: { revert: () => void } | undefined;
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const calm =
			matchMedia('(prefers-reduced-motion: reduce)').matches || !!nav.connection?.saveData;
		if (strip.length && !calm) {
			live = true;
			focus();
			loadMotion()
				.then(({ gsap }) => {
					if (!alive || !root || !row || !track) return;
					const scroller = row;
					const target = track;
					const m = gsap.matchMedia();
					mm = m;
					// From 1024px only: the inner track drifts, never scrollLeft, so the buttons,
					// keys and swipes keep working. At most about 12% of the row's overflow.
					m.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
						gsap.fromTo(
							target,
							{ x: 0 },
							{
								x: () => -stripDrift(scroller.scrollWidth - scroller.clientWidth),
								ease: 'none',
								scrollTrigger: {
									trigger: root,
									start: 'top bottom',
									end: 'bottom top',
									scrub: true,
									invalidateOnRefresh: true,
									onUpdate: () => onScroll()
								}
							}
						);
					});
				})
				.catch(() => {});
		}
		return () => {
			alive = false;
			if (frame) cancelAnimationFrame(frame);
			mm?.revert();
			clips.destroy();
		};
	});
</script>

{#if block.layout === 'gallery'}
	{@const tiles = galleryMoments(plan.moments)}
	{#if tiles.length}<MomentsGallery
			id={block.id}
			title={block.title}
			{tiles}
			{joined}
			indexed={block.index === 'show'}
		/>{/if}
{:else if block.layout === 'strip'}
	{#if strip.length}
		<section
			class="sx"
			class:ready
			id={block.id}
			aria-labelledby={headId}
			bind:this={root}
			use:reveal
		>
			<div class="sx-frame">
				<h2 id={headId} class="pub-display-2">{block.title}</h2>
			</div>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class="sx-row"
				bind:this={row}
				onscroll={onScroll}
				onkeydown={onKey}
				tabindex="0"
				role="region"
				aria-label="{block.title}, pictures and clips"
			>
				<ul class="sx-track" bind:this={track}>
					{#each strip as m, i (i)}
						<li class="sx-tile" class:lit={i === lit} style:--tilt="{stripTilt(i)}deg">
							{#if m.video}
								<video
									src={m.video.src}
									data-poster={m.video.poster ?? m.still?.src}
									data-poster-set={m.video.posterSet}
									muted
									loop
									playsinline
									preload="none"
									aria-label={m.alt}
									style:object-position={m.video.position}
									onplay={() => (playing[i] = true)}
									onpause={() => (playing[i] = false)}
									use:clips.clip={m.id}
								></video>
								{#if ready}
									<button
										type="button"
										class="sx-pp"
										aria-label="{playing[i] ? 'Pause' : 'Play'} clip: {m.alt}"
										onclick={(e) => {
											const v = e.currentTarget.parentElement?.querySelector('video');
											if (v) clips.toggle(v);
										}}
									>
										<Icon name={playing[i] ? 'pause' : 'play'} size={20} stroke={2.2} />
									</button>
								{/if}
							{:else if m.still}
								<img
									src={m.still.src}
									srcset={m.still.srcset}
									sizes="(min-width: 1024px) 420px, 78vw"
									alt={m.alt}
									loading={i < 3 ? 'eager' : 'lazy'}
									decoding="async"
									style:object-position={m.still.position}
								/>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
			{#if strip.length > 1}
				<div class="sx-frame sx-pager">
					<p class="sx-count" aria-live="polite">{current + 1} / {strip.length}</p>
					<div class="sx-btns">
						<button
							type="button"
							class="sx-btn"
							aria-label="Previous"
							disabled={current === 0}
							onclick={() => scrollRow(-1)}
						>
							<Icon name="arrow-left" size={20} stroke={2.2} />
						</button>
						<button
							type="button"
							class="sx-btn"
							aria-label="Next"
							disabled={current >= strip.length - 1}
							onclick={() => scrollRow(1)}
						>
							<Icon name="arrow-right" size={20} stroke={2.2} />
						</button>
					</div>
				</div>
			{/if}
		</section>
	{/if}
{:else if lead}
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
		scroll-margin-top: var(--pub-anchor);
		background: var(--chrome);
		color: var(--white);
		padding: var(--pub-section) var(--pub-gutter);
	}
	.in {
		display: grid;
		gap: var(--pub-stack-2);
		max-width: var(--pub-max);
		margin-inline: auto;
	}
	.mo h2 {
		margin: 0;
		max-width: 20ch;
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-display);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--white);
		text-wrap: balance;
	}
	.board {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--pub-grid-gap);
	}
	figure,
	.gap {
		margin: 0;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: color-mix(in srgb, var(--white) 8%, transparent);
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
	@media (min-width: 720px) {
		.board {
			grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
			grid-template-rows: repeat(2, minmax(0, 1fr));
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

	/* Strip layout. Own class names (sx-), so the band above is untouched. */
	.sx {
		--edge: max(var(--pub-gutter), calc((100% - var(--pub-max)) / 2 + var(--pub-gutter)));
		scroll-margin-top: var(--pub-anchor);
		background: var(--pub-tint);
		color: var(--ink);
		padding-block: var(--pub-section);
		display: grid;
		gap: var(--pub-stack-2);
		overflow-x: clip; /* the drifting track never widens the page */
	}
	.sx-frame {
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding-inline: var(--pub-gutter);
		box-sizing: border-box;
	}
	.sx-frame h2 {
		color: var(--ink);
		max-width: 18ch;
	}
	.sx-row {
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scroll-padding-inline: var(--edge);
		scrollbar-width: thin;
	}
	.sx-track {
		display: flex;
		gap: var(--pub-grid-gap);
		margin: 0;
		padding: var(--s-4) var(--edge);
		list-style: none;
		width: max-content;
		position: relative;
	}
	/* Tall tiles with a shallow arc top and bottom, each at a fixed small tilt (--tilt, by index)
	   that eases to 0 as the tile reaches the centre (--k from the script, 0 until then). */
	.sx-tile {
		position: relative;
		flex: none;
		width: min(74vw, 320px);
		aspect-ratio: 4 / 5.2;
		overflow: hidden;
		border-radius: 50% / 3.4%;
		background: var(--chrome);
		scroll-snap-align: start;
		transform: rotate(calc(var(--tilt, 0deg) * (1 - var(--k, 0))));
		opacity: var(--o, 1);
	}
	.sx-tile img,
	.sx-tile video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.sx-pp {
		position: absolute;
		inset: auto auto var(--s-5) var(--s-5);
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid color-mix(in srgb, var(--white) 50%, transparent);
		border-radius: var(--r-pill);
		background: var(--chrome);
		color: var(--white);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.sx-pp:active {
		transform: scale(0.96);
	}
	.sx-pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.sx-count {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.sx-btns {
		display: flex;
		gap: var(--s-2);
	}
	.sx-btn {
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.sx-btn:active:not(:disabled) {
		transform: scale(0.96);
	}
	.sx-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	@media (min-width: 1024px) {
		.sx-tile {
			width: clamp(290px, 26vw, 400px);
		}
		.sx-track {
			gap: var(--s-4);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		/* Fixed small tilt, full opacity, nothing changes with scroll. */
		.sx-tile {
			transform: rotate(var(--tilt, 0deg));
			opacity: 1;
		}
		.sx-pp,
		.sx-btn {
			transition: none;
		}
	}
</style>
