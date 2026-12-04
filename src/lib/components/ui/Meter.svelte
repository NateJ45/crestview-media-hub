<script lang="ts">
	// A ring meter for one "x of y" (checklist steps, slots filled). The words sit in the
	// middle, so the ring is never the only way to read it.
	import { isZero } from './zero.js';

	let {
		value,
		max,
		label,
		unit = 'done',
		size = 148,
		color = 'var(--sky)'
	}: {
		value: number;
		max: number;
		label: string;
		unit?: string;
		size?: number;
		color?: string;
	} = $props();

	const R = 52;
	const C = 2 * Math.PI * R;
	const frac = $derived(max > 0 ? Math.min(1, Math.max(0, value / max)) : 0);
	const full = $derived(max > 0 && value >= max);
	const none = $derived(isZero(value, max));
</script>

<div
	class="meter"
	style:--size="{size}px"
	style:--c={full ? 'var(--ok)' : color}
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={max}
	aria-valuenow={value}
	aria-valuetext="{value} of {max} {unit}"
>
	<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
		{#if none}
			<!-- Zero: a quiet dotted outline, no track and no arc. -->
			<circle class="outline" cx="60" cy="60" r={R} />
		{:else}
			<circle class="track" cx="60" cy="60" r={R} />
			<circle
				class="fill"
				cx="60"
				cy="60"
				r={R}
				stroke-dasharray={C}
				stroke-dashoffset={C * (1 - frac)}
				style:--from={C}
			/>
		{/if}
	</svg>
	<span class="mid" aria-hidden="true">
		<strong>{value}<span class="of">/{max}</span></strong>
		<small>{unit}</small>
	</span>
</div>

<style>
	.meter {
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
		stroke-width: 12;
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
		animation: fade var(--dur-3) var(--ease-out) both;
		transition:
			stroke-dashoffset var(--dur-3) var(--ease-out),
			stroke var(--dur-swap) var(--press);
	}
	.mid {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		line-height: var(--lh-tight);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	strong {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.of {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	small {
		font-size: var(--t-sm);
		color: var(--ink2);
		margin-top: var(--s-h);
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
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
	/* Dashboards build in (DESIGN.md): the first visit fills the ring after the card rises;
	   later visits draw it at once. */
	:global(html[data-build='in']) .fill {
		animation: sweep var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data));
	}
	:global(html[data-build='still']) .fill {
		animation: none;
	}
</style>
