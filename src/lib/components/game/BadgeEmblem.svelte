<script lang="ts">
	// A badge drawn from simple shapes: the plate follows the tier (disc, square, hexagon, crest),
	// the glyph is one of the hub's icons, the colour is the job's (job badges) or the tier's.
	// Earned: tinted plate and a solid rim. Not yet: a pale dashed outline, no fill, the badge's own glyph at reduced opacity (never a lock). Hidden: an outline
	// with a question mark. `draw` plays the rim drawing in once (the badge moment); under
	// reduced motion it just appears. Stroke, opacity and transform only.
	import Icon from '../Icon.svelte';
	import { PLATES, TIER_PLATE } from '#lib/game-shapes.js';
	import { TIERS, type Badge } from '#lib/badges.js';

	let {
		badge,
		state = 'earned',
		size = 64,
		draw = false
	}: {
		badge: Badge;
		state?: 'earned' | 'locked' | 'hidden';
		size?: number;
		draw?: boolean;
	} = $props();

	const colour = $derived(
		badge.job
			? `var(--${badge.job === 'pro' ? 'pp' : badge.job === 'camera' ? 'cam' : badge.job})`
			: `var(--game-${TIERS[badge.tier].hue})`
	);
	const plate = $derived(PLATES[TIER_PLATE[badge.tier]]);
	const glyph = $derived(state === 'hidden' ? 'help' : badge.glyph);
</script>

<svg
	class="emb {state} t-{badge.tier}"
	class:job={!!badge.job}
	class:draw
	width={size}
	height={size}
	viewBox="0 0 48 48"
	style:--h={colour}
	aria-hidden="true"
	focusable="false"
>
	<path class="plate" d={plate} />
	<path class="rim" d={plate} pathLength="100" />
	{#if state === 'earned' && (badge.tier === 'gold' || badge.tier === 'crown')}
		<path class="inner" d={plate} transform="translate(24 24) scale(0.8) translate(-24 -24)" />
	{/if}
	<g transform="translate(14 14)" class="glyph">
		<Icon name={glyph as never} size={20} stroke={2.2} />
	</g>
</svg>

<style>
	.emb {
		flex-shrink: 0;
		color: var(--h);
	}
	.plate {
		fill: color-mix(in srgb, var(--h) 24%, var(--sf));
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.rim {
		fill: none;
		stroke: var(--h);
		stroke-width: 2.5;
		stroke-linejoin: round;
		stroke-dasharray: 101;
		stroke-dashoffset: 0;
	}
	.job .plate {
		fill: color-mix(in srgb, var(--h) 38%, var(--sf));
	}
	.job .rim {
		stroke-width: 3.2;
	}
	.inner {
		fill: none;
		stroke: var(--h);
		stroke-width: 1.2;
		stroke-linejoin: round;
		opacity: 0.55;
	}
	.t-crown .rim {
		stroke-width: 3.2;
	}
	.glyph {
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.locked,
	.hidden {
		color: var(--ink3);
	}
	.locked .plate {
		fill: none;
	}
	.hidden .plate {
		fill: var(--sf2);
	}
	/* A dashed outline that holds 3:1 on the sheet in both themes (--ln2 is too faint on light). */
	.locked .rim,
	.hidden .rim {
		stroke: color-mix(in srgb, var(--ink3) 65%, var(--sf));
		stroke-width: 1.5;
		stroke-dasharray: 4 3;
	}
	.locked .glyph {
		opacity: 0.55;
	}
	.draw .rim {
		animation: rim-draw var(--dur-count) var(--ease-out) both;
	}
	.draw .plate,
	.draw .glyph {
		animation: emb-in var(--dur-count) var(--dur-count) var(--ease-out) both;
	}
	@keyframes rim-draw {
		from {
			stroke-dashoffset: 101;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes emb-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.draw .rim,
		.draw .plate,
		.draw .glyph {
			animation: none;
		}
		.plate,
		.glyph {
			transition: none;
		}
	}
</style>
