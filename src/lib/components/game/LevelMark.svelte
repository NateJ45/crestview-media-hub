<script lang="ts">
	// A level's emblem: a plate (the shape follows the band of two levels) in the level's hue with
	// the level number on it. Decorative beside the title; pass `label` where it stands alone.
	import { PLATES } from '#lib/game-shapes.js';
	import { levelDef } from '#lib/xp.js';

	let { level, size = 56, label }: { level: number; size?: number; label?: string } = $props();
	const def = $derived(levelDef(level));
</script>

<svg
	class="mark"
	width={size}
	height={size}
	viewBox="0 0 48 48"
	style:--h="var(--game-{def.hue})"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
	focusable="false"
>
	<path class="plate" d={PLATES[def.shape]} />
	<path class="rim" d={PLATES[def.shape]} />
	<text x="24" y="24" dy="0.36em" text-anchor="middle" class="num" class:two={level > 9}>
		{level}
	</text>
</svg>

<style>
	.mark {
		flex-shrink: 0;
	}
	.plate {
		fill: color-mix(in srgb, var(--h) 16%, var(--sf));
	}
	.rim {
		fill: none;
		stroke: var(--h);
		stroke-width: 2.5;
		stroke-linejoin: round;
	}
	.num {
		fill: var(--h);
		font: 800 20px var(--sans);
	}
	.num.two {
		font-size: var(--t-base);
	}
</style>
