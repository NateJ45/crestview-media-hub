<script lang="ts">
	// The Crestview wordmark, inline so its white letters follow `color` (white over the dark
	// hero, ink on a light page). The file is our own asset, never visitor text. The link that
	// holds it carries the accessible name.
	import raw from '#lib/assets/crestview-logo-mark.svg?raw';

	let { height = 30, white = false }: { height?: number; white?: boolean } = $props();
</script>

<span class="logo" class:white style:height="{height}px" aria-hidden="true">{@html raw}</span>

<style>
	.logo {
		display: block;
		aspect-ratio: 220 / 53;
	}
	/* Over the dark hero the blue cross mark would vanish: the whole logo goes white. */
	.white :global([fill='#1A95D3']) {
		fill: currentColor;
	}
	.logo :global(svg) {
		display: block;
		height: 100%;
		width: auto;
	}
</style>
