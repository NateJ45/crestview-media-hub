<script lang="ts">
	// One of the hub's twelve drawings (docs/DESIGN.md "Sketches"). Decoration beside words that
	// already say it, so it is hidden from screen readers. Both themes' files are on the page and
	// the shared theme switch shows one; the other is lazy and never drawn, so it is never fetched.
	// In a page's main card (`now`) a lazy drawing came a second after its words, so there both are
	// asked for with the page itself: a few KB once, kept by the browser.
	import { sketchUrl, type SketchName } from '#lib/sketches.js';

	let {
		name,
		size = 120,
		cut = sketchUrl,
		now = false
	}: {
		/** The drawing of the page's main card, on the first screen: never lazy. */
		now?: boolean;
		name: SketchName;
		size?: number;
		/** At 64px and under, `smallSketchUrl` (sketches-small.ts): fewer, heavier lines. */
		cut?: typeof sketchUrl;
	} = $props();
</script>

<span class="sketch" aria-hidden="true">
	{#each ['light', 'dark'] as const as theme (theme)}
		<img
			class={theme}
			src={cut(name, theme)}
			alt=""
			width={size}
			height={size}
			loading={now ? 'eager' : 'lazy'}
			fetchpriority={now ? 'high' : undefined}
			decoding={now ? 'sync' : 'async'}
		/>
	{/each}
</span>

<style>
	.sketch {
		/* Always in the middle of its card (Nathan, 2026-12-20). */
		display: block;
		width: fit-content;
		margin-inline: auto;
		flex: none;
		line-height: 0;
	}
	.dark {
		display: none;
	}
	:global(:root[data-theme='dark']) .light {
		display: none;
	}
	:global(:root[data-theme='dark']) .dark {
		display: inline;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .light {
			display: none;
		}
		:global(:root:not([data-theme='light'])) .dark {
			display: inline;
		}
	}
</style>
