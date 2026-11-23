<script lang="ts">
	// The Crestview wordmark, inline so its white letters follow `color` (white over the dark
	// hero, ink on a light page). The file is our own asset, never visitor text. The link that
	// holds it carries the accessible name.
	import raw from '#lib/assets/crestview-logo-mark.svg?raw';

	let { height = 30 }: { height?: number } = $props();
</script>

<span class="logo" style:height="{height}px" aria-hidden="true">{@html raw}</span>

<style>
	.logo {
		display: block;
		aspect-ratio: 220 / 53;
	}
	.logo :global(svg) {
		display: block;
		height: 100%;
		width: auto;
	}
</style>
