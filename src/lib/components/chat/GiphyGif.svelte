<script lang="ts">
	// A Giphy GIF in a message or in the search grid. The box is sized from the picture's own width
	// and height, so nothing shifts when it arrives. It plays on load, then after a few loops
	// (`playMs`) rests on a still drawn into a canvas; with reduced motion, or the `still` prop, it
	// starts on the still. `loop` (the search grid) keeps playing, as other chat apps do, unless
	// reduced motion asks for stills. Play or Pause sits in a corner (not in the grid, where the
	// whole tile is already a button). The address is only ever built by `giphyPicture` (Giphy media hosts).
	import { onDestroy, onMount } from 'svelte';
	import { playMs } from '#lib/chat.js';
	import IconButton from '../ui/IconButton.svelte';

	let {
		src,
		width,
		height,
		alt = 'GIF',
		still = false,
		controls = true,
		fill = false,
		loop = false
	}: {
		src: string;
		width: number;
		height: number;
		alt?: string;
		still?: boolean;
		controls?: boolean;
		fill?: boolean;
		loop?: boolean;
	} = $props();

	let mode = $state<'play' | 'still'>('still');
	let box = $state<HTMLElement>();
	let img = $state<HTMLImageElement>();
	let canvas = $state<HTMLCanvasElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seen = false;
	let observer: IntersectionObserver | undefined;

	function paint(source: CanvasImageSource, w: number, h: number) {
		if (!canvas || !w || !h) return;
		canvas.width = w;
		canvas.height = h;
		canvas.getContext('2d')?.drawImage(source, 0, 0, w, h);
	}

	function rest() {
		clearTimeout(timer);
		if (img?.complete && img.naturalWidth) paint(img, img.naturalWidth, img.naturalHeight);
		mode = 'still';
	}

	function play() {
		mode = 'play';
		clearTimeout(timer);
		if (loop) return;
		timer = setTimeout(rest, playMs(2000));
	}

	/** The first frame, from a picture that is not on the page, drawn once the tile is in view. */
	function firstFrame() {
		if (seen) return;
		seen = true;
		const im = new Image();
		im.onload = () => paint(im, im.naturalWidth, im.naturalHeight);
		im.src = src;
	}

	onMount(() => {
		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduced || (still && !loop)) {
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

<div class="box" class:fill bind:this={box} style:--ar={width / Math.max(1, height)}>
	{#if mode === 'play'}
		<img bind:this={img} class="pic" {src} {alt} {width} {height} draggable="false" />
	{/if}
	<canvas bind:this={canvas} class="pic" hidden={mode === 'play'} aria-label={alt} {width} {height}>
		{alt}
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
</style>
