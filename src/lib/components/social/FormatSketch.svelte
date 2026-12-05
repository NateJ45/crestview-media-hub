<script lang="ts">
	// A small drawn example of a format (docs/REFERENCE.md "Social desk", DESIGN.md "Social desk"): an inline
	// SVG built from plain shapes and the theme tokens, so it reads in light and dark. It is a
	// diagram of the shape of the post (a grid of pictures, an upright screen, slides, a quote
	// card, looping words, a portrait), never a photo and never text that names anyone. It is
	// decoration beside the format's title, so it is hidden from screen readers.
	import type { DrawingKind } from '#lib/social-lists.js';

	let { kind, size = 112 }: { kind: DrawingKind; size?: number } = $props();
</script>

<svg
	class="sketch"
	viewBox="0 0 120 90"
	width={size}
	height={size * 0.75}
	aria-hidden="true"
	focusable="false"
>
	<rect class="stage" x="1" y="1" width="118" height="88" rx="8" />
	{#if kind === 'photo-grid'}
		<!-- six pictures, the first one the strongest -->
		<rect class="soft" x="12" y="12" width="44" height="40" rx="4" />
		<circle class="mark" cx="26" cy="26" r="5" />
		<path class="line" d="M14 50 L28 38 L38 46 L46 38 L55 48" />
		<rect class="tile" x="62" y="12" width="20" height="18" rx="3" />
		<rect class="tile" x="86" y="12" width="20" height="18" rx="3" />
		<rect class="tile" x="62" y="34" width="20" height="18" rx="3" />
		<rect class="tile" x="86" y="34" width="20" height="18" rx="3" />
		<rect class="tile" x="12" y="58" width="20" height="18" rx="3" />
		<rect class="tile" x="36" y="58" width="20" height="18" rx="3" />
		<rect class="tile" x="62" y="58" width="20" height="18" rx="3" />
		<rect class="tile" x="86" y="58" width="20" height="18" rx="3" />
	{:else if kind === 'upright-video'}
		<!-- a phone-shaped upright screen, a play mark, a caption bar and safe-zone corners -->
		<rect class="soft" x="40" y="8" width="40" height="74" rx="6" />
		<path class="mark-fill" d="M54 36 L54 54 L68 45 Z" />
		<rect class="bar" x="46" y="62" width="28" height="4" rx="2" />
		<rect class="bar short" x="50" y="69" width="20" height="4" rx="2" />
		<path class="corner" d="M44 16 h6 M44 16 v6 M76 16 h-6 M76 16 v6" />
		<circle class="tile-dot" cx="22" cy="45" r="3" />
		<circle class="tile-dot" cx="98" cy="45" r="3" />
	{:else if kind === 'slides'}
		<!-- three slides: the hook, the middle, the details -->
		<rect class="tile" x="8" y="22" width="30" height="40" rx="4" />
		<rect class="soft" x="45" y="16" width="32" height="46" rx="4" />
		<rect class="tile" x="84" y="22" width="28" height="40" rx="4" />
		<rect class="bar" x="51" y="24" width="20" height="5" rx="2" />
		<rect class="bar short" x="51" y="33" width="14" height="3" rx="1.5" />
		<circle class="mark" cx="61" cy="47" r="6" />
		<rect class="bar" x="14" y="30" width="18" height="3" rx="1.5" />
		<rect class="bar short" x="90" y="30" width="16" height="3" rx="1.5" />
		<rect class="bar short" x="90" y="38" width="12" height="3" rx="1.5" />
		<circle class="dot on" cx="52" cy="74" r="2.6" />
		<circle class="dot" cx="61" cy="74" r="2.6" />
		<circle class="dot" cx="70" cy="74" r="2.6" />
	{:else if kind === 'quote-card'}
		<!-- a square card: a big plain line over a soft picture, a reference underneath -->
		<rect class="soft" x="30" y="8" width="60" height="74" rx="5" />
		<path class="line" d="M32 70 L50 54 L64 64 L76 52 L88 66" />
		<path class="mark-fill" d="M40 22 h8 v8 h-4 q0 5 -4 6 z" />
		<rect class="bar" x="40" y="40" width="40" height="4" rx="2" />
		<rect class="bar short" x="40" y="47" width="30" height="4" rx="2" />
		<rect class="bar faint" x="40" y="74" width="18" height="3" rx="1.5" />
	{:else if kind === 'text-loop'}
		<!-- dark quiet footage, a short list of words, an arrow that flows back to the start -->
		<rect class="dark" x="14" y="12" width="92" height="62" rx="6" />
		<rect class="word" x="34" y="32" width="52" height="4" rx="2" />
		<rect class="word" x="40" y="42" width="40" height="4" rx="2" />
		<rect class="word" x="36" y="52" width="48" height="4" rx="2" />
		<path class="loop" d="M96 66 C108 66 108 80 60 80 C20 80 14 74 20 66" />
		<path class="mark-fill" d="M17 72 L22 62 L27 71 Z" />
	{:else}
		<!-- portrait: a head and shoulders in an upright frame, a short line under it -->
		<rect class="soft" x="38" y="8" width="44" height="62" rx="6" />
		<circle class="mark" cx="60" cy="31" r="9" />
		<path class="mark-fill" d="M42 70 C42 52 78 52 78 70 Z" />
		<rect class="bar" x="40" y="76" width="40" height="4" rx="2" />
	{/if}
</svg>

<style>
	.sketch {
		display: block;
		flex: none;
		max-width: 100%;
		height: auto;
	}
	.stage {
		fill: var(--card);
		stroke: color-mix(in srgb, var(--ink) 16%, transparent);
		stroke-width: 1;
	}
	.soft {
		fill: var(--a-pinkbg);
		stroke: var(--a-pink);
		stroke-width: 1.5;
	}
	.tile {
		fill: color-mix(in srgb, var(--ink) 9%, transparent);
	}
	.dark {
		fill: color-mix(in srgb, var(--ink) 82%, var(--card));
	}
	.word {
		fill: var(--card);
	}
	.mark {
		fill: var(--a-pink);
	}
	.mark-fill {
		fill: var(--a-pink);
	}
	.line {
		fill: none;
		stroke: var(--a-pink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.loop {
		fill: none;
		stroke: var(--a-pink);
		stroke-width: 2;
		stroke-linecap: round;
	}
	.corner {
		fill: none;
		stroke: var(--a-pink);
		stroke-width: 1.5;
		stroke-linecap: round;
	}
	.bar {
		fill: var(--ink2);
	}
	.bar.short {
		opacity: 0.6;
	}
	.bar.faint {
		opacity: 0.4;
	}
	.dot {
		fill: color-mix(in srgb, var(--ink) 25%, transparent);
	}
	.dot.on {
		fill: var(--a-pink);
	}
	.tile-dot {
		fill: color-mix(in srgb, var(--ink) 18%, transparent);
	}
</style>
