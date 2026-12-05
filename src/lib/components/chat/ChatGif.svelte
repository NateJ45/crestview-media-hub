<script lang="ts">
	// A shelf GIF in a message or the shelf picker. The box is sized from the GIF's own width and
	// height, so nothing shifts when the picture arrives. It plays on load, then after a few loops
	// (`playMs`) rests on a still drawn into a canvas; with reduced motion, or the `still` prop, it
	// starts on the still. A Play or Pause button sits in a corner (not on the shelf grid, where the
	// whole tile is already a button). An id that is not on the shelf draws a quiet placeholder.
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import { playMs } from '#lib/chat.js';
	import type { Shelf } from '#lib/chat-ui.js';
	import IconButton from '../ui/IconButton.svelte';

	let {
		id,
		still = false,
		controls = true,
		fill = false
	}: { id: string; still?: boolean; controls?: boolean; fill?: boolean } = $props();

	const gif = $derived((page.data.shelf as Shelf | undefined)?.gifs.find((g) => g.id === id));

	let mode = $state<'play' | 'still'>('still');
	let box = $state<HTMLElement>();
	let img = $state<HTMLImageElement>();
	let canvas = $state<HTMLCanvasElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seen = false;
	let observer: IntersectionObserver | undefined;

	function paint(src: CanvasImageSource, w: number, h: number) {
		if (!canvas || !w || !h) return;
		canvas.width = w;
		canvas.height = h;
		canvas.getContext('2d')?.drawImage(src, 0, 0, w, h);
	}

	function rest() {
		clearTimeout(timer);
		if (img?.complete && img.naturalWidth) paint(img, img.naturalWidth, img.naturalHeight);
		mode = 'still';
	}

	function play() {
		if (!gif) return;
		mode = 'play';
		clearTimeout(timer);
		timer = setTimeout(rest, playMs(gif.loopMs));
	}

	/** The first frame, from a picture that is not on the page, drawn once the tile is in view. */
	function firstFrame() {
		if (!gif || seen) return;
		seen = true;
		const im = new Image();
		im.onload = () => paint(im, im.naturalWidth, im.naturalHeight);
		im.src = gif.url;
	}

	onMount(() => {
		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!gif) return;
		if (still || reduced) {
			if (box && 'IntersectionObserver' in window) {
				observer = new IntersectionObserver((entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						observer?.disconnect();
						firstFrame();
					}
				});
				observer.observe(box);
			} else firstFrame();
		} else play();
	});
	onDestroy(() => {
		clearTimeout(timer);
		observer?.disconnect();
	});
</script>

{#if gif}
	<div class="box" class:fill bind:this={box} style:--ar={gif.width / Math.max(1, gif.height)}>
		{#if mode === 'play'}
			<img
				bind:this={img}
				class="pic"
				src={gif.url}
				alt={gif.title}
				width={gif.width}
				height={gif.height}
				draggable="false"
			/>
		{/if}
		<canvas
			bind:this={canvas}
			class="pic"
			hidden={mode === 'play'}
			aria-label={gif.title}
			width={gif.width}
			height={gif.height}
		>
			{gif.title}
		</canvas>
		{#if controls}
			<span class="ctl">
				{#if mode === 'play'}
					<IconButton icon="pause" label="Pause GIF" onclick={rest} />
				{:else}
					<IconButton icon="play" label="Play GIF" onclick={play} />
				{/if}
			</span>
		{/if}
	</div>
{:else}
	<div class="unknown">
		<span class="word" aria-hidden="true">GIF</span>
		<img
			class="pic"
			src="/my/chat/files/{id}"
			alt="GIF"
			loading="lazy"
			draggable="false"
			onerror={(e) => ((e.currentTarget as HTMLElement).hidden = true)}
		/>
	</div>
{/if}

<style>
	.box {
		position: relative;
		width: min(100%, calc(var(--s-16) * 4), calc(var(--s-16) * 5 * var(--ar)));
		aspect-ratio: var(--ar);
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
	}
	.box.fill {
		width: 100%;
	}
	.pic {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.pic[hidden] {
		display: none;
	}
	.ctl {
		position: absolute;
		inset-block-end: var(--s-1);
		inset-inline-end: var(--s-1);
		display: grid;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.unknown {
		position: relative;
		display: grid;
		place-items: center;
		width: calc(var(--s-12) * 4);
		max-width: 100%;
		aspect-ratio: 1;
		border-radius: var(--r-sm);
		background: var(--sf2);
		overflow: hidden;
	}
	.unknown > * {
		grid-area: 1 / 1;
	}
	.word {
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
	}
</style>
