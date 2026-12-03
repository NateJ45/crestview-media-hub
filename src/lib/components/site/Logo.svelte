<script lang="ts">
	// The Media Team logo (the church's mark and name over "MEDIA TEAM"), inline so its white letters follow `color` (white over the dark
	// hero, ink on a light page). The file is our own asset, never visitor text. The link that
	// holds it carries the accessible name.
	import raw from '#lib/assets/media-team-logo-mark.svg?raw';

	let { height = 30, white = false }: { height?: number; white?: boolean } = $props();
</script>

<span class="logo" class:white style:--logo-h="{height}px" aria-hidden="true">{@html raw}</span>

<style>
	.logo {
		display: block;
		/* A parent may set --logo-fit to shrink it where room is short (TopLine under 480px). */
		height: var(--logo-fit, var(--logo-h));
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
