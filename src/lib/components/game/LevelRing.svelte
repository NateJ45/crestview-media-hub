<script lang="ts">
	// Your level's emblem inside a ring that fills to your place in the level. The ring draws in
	// once (under 250ms) and not at all under reduced motion. Decorative: the words beside it
	// carry the level and the XP, so colour and shape are never the only way to read it.
	import LevelMark from './LevelMark.svelte';
	import type { LevelInfo } from '#lib/xp.js';

	let {
		level,
		colour = 'var(--game-gold)',
		size = 92
	}: { level: LevelInfo; colour?: string; size?: number } = $props();

	const R = 44;
	const C = 2 * Math.PI * R;
	const frac = $derived(level.next ? Math.min(1, Math.max(0, level.fraction)) : 1);
</script>

<div class="lr" style:--size="{size}px" style:--c={colour} aria-hidden="true">
	<svg viewBox="0 0 100 100" focusable="false">
		<circle class="track" cx="50" cy="50" r={R} />
		<circle
			class="fill"
			cx="50"
			cy="50"
			r={R}
			stroke-dasharray={C}
			stroke-dashoffset={C * (1 - frac)}
			style:--from={C}
		/>
	</svg>
	<span class="mark"><LevelMark level={level.def.level} size={size * 0.52} /></span>
</div>

<style>
	.lr {
		position: relative;
		flex: none;
		width: var(--size);
		height: var(--size);
	}
	svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	circle {
		fill: none;
		stroke-width: 8;
	}
	.track {
		stroke: var(--well);
	}
	.fill {
		stroke: var(--c);
		stroke-linecap: round;
		animation: sweep var(--dur-2) var(--ease-out) both;
	}
	.mark {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	@keyframes sweep {
		from {
			stroke-dashoffset: var(--from);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			animation: none;
		}
	}
</style>
