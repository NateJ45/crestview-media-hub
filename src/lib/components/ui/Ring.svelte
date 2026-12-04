<script lang="ts">
	// A small progress ring for one "x of y" (a course, a job path, a checklist). The words sit
	// in the middle and the accessible text says "x of y", so colour and shape are never the only
	// way to read it. It sweeps in over --dur-3 and not at all under reduced motion. For a bigger
	// ring with a unit under the number use `Meter`.
	import { countUp } from '#lib/motion.js';
	import { isZero } from './zero.js';

	let {
		value,
		max,
		label,
		unit = 'done',
		size = 72,
		color = 'var(--sky)',
		sub
	}: {
		value: number;
		max: number;
		/** What it counts, for screen readers: "Sound path". */
		label: string;
		unit?: string;
		size?: number;
		color?: string;
		/** A line of words under the ring (drawn by the ring, so it never drifts from it). */
		sub?: string;
	} = $props();

	const R = 40;
	const C = 2 * Math.PI * R;
	const frac = $derived(max > 0 ? Math.min(1, Math.max(0, value / max)) : 0);
	const full = $derived(max > 0 && value >= max);
	const none = $derived(isZero(value, max));
</script>

<figure class="ring" style:--size="{size}px" style:--c={full ? 'var(--ok)' : color}>
	<div
		class="dial"
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
		aria-valuetext="{value} of {max} {unit}"
	>
		<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
			{#if none}
				<!-- Zero: a quiet dotted outline, no track and no arc. -->
				<circle class="outline" cx="50" cy="50" r={R} />
			{:else}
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
			{/if}
		</svg>
		<span class="mid readout" aria-hidden="true">
			<span use:countUp>{value}</span><span class="of">/{max}</span>
		</span>
	</div>
	{#if sub}<figcaption>{sub}</figcaption>{/if}
</figure>

<style>
	.ring {
		margin: 0;
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
	}
	.dial {
		position: relative;
		width: var(--size);
		height: var(--size);
		flex-shrink: 0;
	}
	svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	circle {
		fill: none;
		stroke-width: 10;
	}
	.track {
		stroke: var(--sf2);
	}
	circle.outline {
		stroke: var(--ln2);
		stroke-width: 2;
		stroke-dasharray: 2 6;
	}
	.fill {
		stroke: var(--c);
		stroke-linecap: round;
		animation: sweep var(--dur-3) var(--ease-out) both;
		transition:
			stroke-dashoffset var(--dur-3) var(--ease-out),
			stroke var(--dur-swap) var(--press);
	}
	.mid {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: var(--w-bold);
		font-size: calc(var(--size) * 0.28);
		color: var(--ink);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.of {
		font-weight: var(--w-semi);
		font-size: 0.75em;
		color: var(--ink2);
	}
	figcaption {
		font-size: var(--t-sm);
		color: var(--ink2);
		text-align: center;
		max-width: 12ch;
		line-height: var(--lh-snug);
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
	/* Dashboards build in (DESIGN.md): the first visit sweeps after the card rises; later
	   visits draw it at once. */
	:global(html[data-build='in']) .fill {
		animation: sweep var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data));
	}
	:global(html[data-build='still']) .fill {
		animation: none;
	}
</style>
