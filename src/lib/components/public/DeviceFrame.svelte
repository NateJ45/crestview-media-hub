<script lang="ts">
	// A generic phone drawn in CSS (docs/PUBLIC-REDESIGN-PLAN.md section 8): a rounded rectangle,
	// a 10px near-black bezel, 9:19.5, and nothing else (no notch, island, buttons, logo or
	// status bar). It holds live components, so it stays sharp and follows the theme. The screen
	// is decorative-plus-described: `label` says what it shows (the figure's name), the content
	// inside is inert (no focus, no taps) and gets its own small type scale in container units.
	import type { Snippet } from 'svelte';

	let { label, children }: { label: string; children: Snippet } = $props();
</script>

<figure class="device" aria-label={label}>
	<div class="screen" inert>
		{@render children()}
	</div>
</figure>

<style>
	.device {
		--bezel: #0b0d12; /* the phone bezel: fixed black */
		/* The parent sets --frame-w; the frame never passes its column. */
		box-sizing: border-box;
		position: relative;
		width: min(100%, var(--frame-w, 100%));
		aspect-ratio: 9 / 19.5;
		margin: 0;
		padding: var(--s-2h);
		border-radius: var(--r-xl);
		background: var(--bezel);
		box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
			/* a 1px highlight just inside the bezel's edge, then the outline, then a soft lift */
			inset 0 0 0 1px color-mix(in srgb, var(--pub-on-stage) 16%, transparent),
			0 0 0 1px color-mix(in srgb, var(--pub-on-stage) 18%, transparent),
			0 12px 28px -12px color-mix(in srgb, var(--pub-stage), #000 60%),
			0 40px 80px -28px rgb(0 0 0 / 0.7);
	}
	.screen {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: var(--r-xl);
		container-type: size;
		/* The signed-in console look: a deeper navy with quiet raised tiles. */
		--ps-bg: color-mix(in srgb, var(--pub-stage), #000 38%);
		--ps-tile: color-mix(in srgb, var(--pub-on-stage) 9%, var(--ps-bg));
		--ps-line: color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
		--ps-ink: var(--pub-on-stage);
		--ps-quiet: var(--pub-quiet-on-stage);
		/* The screen's own type scale, in container widths so a small frame is a small phone. */
		--ps-title: 6.4cqw;
		--ps-text: 4.4cqw;
		--ps-small: 3.7cqw;
		--ps-pad: 5.5cqw;
		background: var(--ps-bg);
		color: var(--ps-ink);
		font-family: var(--sans);
		font-size: var(--ps-text);
		line-height: var(--lh-snug);
		text-align: left;
		/* Let the panel lines of the preview be crisp, never selectable. */
		user-select: none;
		-webkit-user-select: none;
	}
	/* Container units on .screen itself resolve against the page, not the phone, so the base size
	   is set again on whatever the screen holds (a screen or a stack of layers). */
	.screen > :global(*) {
		font-size: var(--ps-text);
	}
</style>
