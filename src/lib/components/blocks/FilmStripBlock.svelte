<script lang="ts">
	// A contact sheet of the team's short clips on the Creative page (public lift step 10): one
	// large frame that plays, a row of frames under it, numbered like a sheet of film. One clip
	// plays at a time, muted and looping; choosing a frame plays that one. It starts by itself only
	// while on screen and only when motion is welcome (not under reduced motion or Save-Data); a
	// 44px Pause is always beside it, and once paused by hand it stays paused. Without a script
	// the large frame shows its poster and every frame is drawn. Patterns from Details: a strip of
	// frames with one lit (Robot, Roxy de Groot), a segmented progress row (Storey), a numbered
	// ruler under a wide panel (Ciel Rose). DESIGN.md "Portfolio page".
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { resolveFrames } from '#lib/blocks/portfolio.js';
	import type { FilmStripBlock } from '#lib/blocks/types.js';
	import { isCalm } from '#lib/components/public/play-in-view.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { posterFor } from '#lib/poster.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: FilmStripBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const frames = $derived(resolveFrames(block.items, page.data.libraryVideos));

	let cur = $state(0);
	let playing = $state(false);
	let ready = $state(false);
	let calm = $state(true);
	let heldByHand = false;
	let visible = false;
	let screen = $state<HTMLElement>();
	let vid = $state<HTMLVideoElement>();
	const frame = $derived(frames[Math.min(cur, Math.max(0, frames.length - 1))]);

	function play() {
		const v = vid;
		if (!v) return;
		v.play().catch(() => (playing = false));
	}
	function toggle() {
		if (!vid) return;
		if (vid.paused) {
			heldByHand = false;
			play();
		} else {
			heldByHand = true;
			vid.pause();
		}
	}
	async function choose(i: number) {
		cur = i;
		heldByHand = false;
		// The new frame's video element is drawn by the {#key}: wait for it, then play.
		await tick();
		play();
	}
	function onKeyRow(e: KeyboardEvent) {
		const n = frames.length;
		if (!n) return;
		let to = -1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (cur + 1) % n;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (cur - 1 + n) % n;
		else if (e.key === 'Home') to = 0;
		else if (e.key === 'End') to = n - 1;
		if (to < 0) return;
		e.preventDefault();
		choose(to);
		(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')[to]?.focus();
	}

	onMount(() => {
		const nav = navigator as Navigator & {
			connection?: { saveData?: boolean; effectiveType?: string };
		};
		calm = isCalm({
			reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
			saveData: nav.connection?.saveData,
			effectiveType: nav.connection?.effectiveType
		});
		ready = true;
		if (!screen || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver(
			(es) => {
				visible = es.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5);
				if (!vid) return;
				if (visible && !calm && !heldByHand) play();
				else if (!visible) vid.pause();
			},
			{ threshold: [0, 0.5, 1] }
		);
		io.observe(screen);
		return () => io.disconnect();
	});

	const thumb = (f: { poster: string | null; posterSet: string | null }) =>
		f.posterSet?.split(',')[0]?.trim().split(/\s+/)[0] ?? f.poster ?? '';
</script>

{#if frames.length}
	<section class="fs pub-on-stage" id={block.id} aria-labelledby={headId} data-ground="stage">
		<div class="top">
			{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
			<h2 class="pub-display-2" id={headId}>{block.title}</h2>
			{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
		</div>

		<div class="sheet">
			<div class="screen" bind:this={screen}>
				{#key frame.id}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						bind:this={vid}
						src={frame.src}
						poster={posterFor(frame.posterSet, 960, frame.poster) ?? undefined}
						muted
						loop
						playsinline
						preload="metadata"
						aria-label={frame.caption}
						style:object-position={frame.position}
						onplay={() => (playing = true)}
						onpause={() => (playing = false)}
					></video>
				{/key}
				{#if ready}
					<button
						type="button"
						class="pp"
						aria-label="{playing ? 'Pause' : 'Play'} clip: {frame.caption}"
						onclick={toggle}
					>
						<Icon name={playing ? 'pause' : 'play'} size={22} stroke={2.2} />
					</button>
				{/if}
			</div>
			<p class="now" aria-live="polite">
				<span class="fig">{frame.figure} / {String(frames.length).padStart(2, '0')}</span>
				<span class="what">{frame.caption}</span>
			</p>

			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<ol class="row" aria-label="{block.title}, frames" onkeydown={onKeyRow}>
				{#each frames as f (f.id)}
					<li>
						<button
							type="button"
							class="thumb"
							class:on={f.index === cur}
							aria-label="Frame {f.figure}: {f.caption}"
							aria-current={f.index === cur ? 'true' : undefined}
							tabindex={f.index === cur ? 0 : -1}
							onclick={() => choose(f.index)}
						>
							{#if f.poster || f.posterSet}
								<img
									src={thumb(f)}
									alt=""
									width="320"
									height="180"
									loading="lazy"
									decoding="async"
									style:object-position={f.position}
								/>
							{:else}
								<PhotoPlaceholder tone="video" icon="video" />
							{/if}
							<span class="n">{f.figure}</span>
						</button>
					</li>
				{/each}
			</ol>
		</div>
	</section>
{/if}

<style>
	.fs {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	.fs::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-stage);
	}
	.top {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		margin: 0;
		overflow-wrap: break-word;
	}
	.eyebrow {
		margin: 0;
		color: var(--pub-quiet-on-stage);
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	.sheet {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.screen {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--r-md);
		background: var(--ph);
	}
	.screen video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.pp {
		position: absolute;
		right: var(--s-3);
		bottom: var(--s-3);
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid color-mix(in srgb, var(--white) 40%, transparent);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--pub-stage) 72%, transparent);
		color: var(--white);
		cursor: pointer;
	}
	.pp:focus-visible,
	.thumb:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.now {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.fig {
		color: var(--pub-quiet-on-stage);
		font-variant-numeric: tabular-nums;
	}
	.row {
		list-style: none;
		margin: 0;
		padding: var(--s-3) 0 0;
		display: flex;
		gap: var(--s-2);
		overflow-x: auto;
		scrollbar-width: thin;
		border-top: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
	}
	.row li {
		flex: 0 0 clamp(7rem, 18vw, 10rem);
		min-width: 0;
	}
	.thumb {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		padding: 0;
		border: 2px solid transparent;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--ph);
		cursor: pointer;
		opacity: 0.62;
		transition: opacity var(--dur-swap);
	}
	.thumb:hover,
	.thumb.on {
		opacity: 1;
	}
	.thumb.on {
		border-color: var(--pub-on-stage);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.n {
		position: absolute;
		left: var(--s-1);
		bottom: var(--s-1);
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--pub-stage) 78%, transparent);
		color: var(--pub-on-stage);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	@media (prefers-reduced-motion: reduce) {
		.thumb {
			transition: none;
		}
	}
</style>
