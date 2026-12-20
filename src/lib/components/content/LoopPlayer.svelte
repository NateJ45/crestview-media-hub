<script lang="ts">
	// The announcement loop on the projector: black, edge to edge, no chrome. Pictures stay for
	// their seconds, clips play to the end, then the next; the list is asked for again every five
	// minutes so a slide past its end date drops off by itself. Click or press F for full screen,
	// Space pauses, the arrows step. Reduced motion gets a plain cut instead of a fade. The pointer
	// hides itself after a few seconds still.
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { prefersReducedMotion } from '#lib/motion.js';
	import type { LoopPlayerData } from '#lib/prep.js';

	let { data }: { data: LoopPlayerData } = $props();

	let index = $state(0);
	let paused = $state(false);
	let still = $state(false);
	let calm = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let idle: ReturnType<typeof setTimeout> | undefined;

	const slides = $derived(data.slides);
	const current = $derived(slides.length ? slides[index % slides.length] : null);

	function next(by = 1) {
		if (!slides.length) return;
		index = (index + by + slides.length) % slides.length;
	}

	// A picture advances on a timer; a clip advances when it ends (its `onended`).
	$effect(() => {
		clearTimeout(timer);
		const s = current;
		if (!s || s.video || paused || slides.length < 2) return;
		timer = setTimeout(() => next(), s.seconds * 1000);
		return () => clearTimeout(timer);
	});

	function wake() {
		still = false;
		clearTimeout(idle);
		idle = setTimeout(() => (still = true), 4000);
	}

	function fullscreen() {
		if (document.fullscreenElement) void document.exitFullscreen();
		else void document.documentElement.requestFullscreen?.();
	}

	function key(e: KeyboardEvent) {
		if (e.key === 'f' || e.key === 'F') {
			if (singleKeys.on && !e.ctrlKey && !e.metaKey && !e.altKey) fullscreen();
		} else if (e.key === ' ') {
			e.preventDefault();
			paused = !paused;
		} else if (e.key === 'ArrowRight') next(1);
		else if (e.key === 'ArrowLeft') next(-1);
	}

	onMount(() => {
		calm = prefersReducedMotion();
		wake();
		const refresh = setInterval(() => void invalidateAll(), 5 * 60_000);
		return () => {
			clearInterval(refresh);
			clearTimeout(timer);
			clearTimeout(idle);
		};
	});
</script>

<svelte:head>
	<title>Announcement loop</title>
	<meta name="robots" content="noindex" />
</svelte:head>
<svelte:window onkeydown={key} onmousemove={wake} />

<main class="stage" class:still aria-label="Announcement loop">
	<button type="button" class="fs" onclick={fullscreen}>Full screen</button>
	{#if current}
		{#key current.id}
			{#if current.video}
				<!-- svelte-ignore a11y_media_has_caption -->
				<video
					class="slide"
					class:calm
					src={current.src}
					autoplay
					muted
					playsinline
					aria-label={current.alt}
					onended={() => (slides.length > 1 ? next() : undefined)}
					loop={slides.length < 2}
				></video>
			{:else}
				<img class="slide" class:calm src={current.src} alt={current.alt} />
			{/if}
		{/key}
		<p class="state" aria-live="polite">
			{paused
				? 'Paused. Press space to carry on.'
				: `Slide ${(index % slides.length) + 1} of ${slides.length}`}
		</p>
	{:else}
		<div class="none">
			<p>Nothing is on the loop today.</p>
			<p class="hint">
				A leader adds slides under Sunday prep. This page checks again every five minutes.
			</p>
		</div>
	{/if}
</main>

<style>
	:global(html),
	:global(body) {
		background: #000; /* raw-ok: true black */
	}
	.stage {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		background: #000; /* raw-ok: a projector wants true black in both themes */
		color: #fff; /* raw-ok: text on the black stage */
		cursor: pointer;
	}
	.stage.still {
		cursor: none;
	}
	.fs {
		position: absolute;
		top: var(--s-4);
		right: var(--s-4);
		z-index: 1;
		min-height: var(--control-h, 40px);
		padding-inline: var(--s-4);
		font: inherit;
		font-size: var(--t-sm);
		color: #fff; /* raw-ok: on the black stage */
		background: rgb(255 255 255 / 0.14); /* raw-ok: a quiet button on black */
		border: 1px solid rgb(255 255 255 / 0.4); /* raw-ok: on black */
		border-radius: var(--r-sm);
		cursor: pointer;
		transition: opacity var(--dur-2);
	}
	.stage.still .fs:not(:focus-visible) {
		opacity: 0;
	}
	.slide {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		object-fit: contain;
		animation: fade var(--dur-3) var(--ease-out) both;
	}
	.slide.calm {
		animation: none;
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.slide {
			animation: none;
		}
	}
	.state {
		position: absolute;
		inset-inline: 0;
		bottom: var(--s-4);
		margin: 0;
		text-align: center;
		font-size: var(--t-sm);
		color: #d3d7df; /* raw-ok: legible on black */
		opacity: 1;
		transition: opacity var(--dur-2);
	}
	.stage.still .state {
		opacity: 0;
	}
	.none {
		text-align: center;
		padding: var(--s-6);
	}
	/* Read from the back of the room: the TV sizes, which follow the screen's width. */
	.none p {
		margin: 0 0 var(--s-3);
		font-size: var(--t-tv-lg);
		font-weight: var(--w-semi);
	}
	.none .hint {
		font-size: var(--t-tv-sm);
		font-weight: var(--w-regular);
		max-width: 32ch; /* raw-ok: a readable measure on the stage */
		margin-inline: auto;
		color: #d3d7df; /* raw-ok: legible on black */
	}
</style>
