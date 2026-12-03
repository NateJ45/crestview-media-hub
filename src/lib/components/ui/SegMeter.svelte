<script lang="ts">
	// A segmented meter (booth piece E): one segment per step, lit when the step is done, in ONE
	// colour (a job's, or sky). Borrowed from a sound desk's meter but never its green, amber and
	// red: on a desk those mean "how loud", and red at the top of a progress bar would read as
	// trouble. The words "3 of 8 done" always sit beside it. Over `MAX_SEGMENTS` steps it draws a
	// plain bar instead, so segments never get too thin to read.
	import { segments } from '#lib/seg-meter.js';
	import { isZero, zeroWords } from './zero.js';

	let {
		value,
		max,
		label,
		unit = 'done',
		tone,
		hideLabel = false,
		thin = false,
		zero
	}: {
		value: number;
		max: number;
		label: string;
		unit?: string;
		/** A job colour for the lit segments (the label or the card must name the job). */
		tone?: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		/** Keep the words for screen readers only (the card header already says them). */
		hideLabel?: boolean;
		/** A slimmer rail (10px) for panels and rows: the console variant. The words stay. */
		thin?: boolean;
		/** Words at zero, in place of the empty segments (default: "Not started, 5 to go"). */
		zero?: string;
	} = $props();

	const lit = $derived(Math.max(0, Math.min(value, max)));
	const segs = $derived(segments(lit, max));
	const pct = $derived(max > 0 ? Math.round((lit / max) * 100) : 0);
	const none = $derived(isZero(lit, max));
	const noneWords = $derived(zero ?? zeroWords(max, unit));
	const colour = $derived(tone ? `var(--${tone}solid)` : 'var(--sky)');
</script>

<div class="sm" class:full={max > 0 && lit === max} class:thin>
	<div class="top" class:visually-hidden={hideLabel}>
		<span class="label">{label}</span>
		<span class="count" class:none>{none ? noneWords : `${lit} of ${max} ${unit}`}</span>
	</div>
	<div
		class="track"
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={lit}
		aria-valuetext="{lit} of {max} {unit}"
		style:--seg={colour}
		class:visually-hidden={none}
	>
		{#if none}
			<!-- Zero draws no track: the words above say it. -->
		{:else if segs.length}
			{#each segs as on, i (i)}
				<span class="seg" class:on style:--i={i}></span>
			{/each}
		{:else}
			<span class="bar" style:width="{pct}%"></span>
		{/if}
	</div>
</div>

<style>
	.sm {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
	}
	.label {
		font-weight: var(--w-bold);
	}
	.count {
		color: var(--ink2);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.count.none {
		font-weight: var(--w-medium);
	}
	.track {
		display: flex;
		gap: var(--s-1);
		height: 18px;
	}
	.thin .track {
		height: 10px;
		gap: var(--s-h);
	}
	.thin .seg {
		border-radius: var(--r-hair);
	}
	.seg {
		flex: 1;
		min-width: 0;
		border-radius: var(--r-hair);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
	}
	.seg.on {
		background: var(--seg);
		box-shadow: none;
	}
	.bar {
		border-radius: var(--r-hair);
		background: var(--seg);
	}
	.track:has(.bar) {
		background: var(--sf2);
		border-radius: var(--r-hair);
		box-shadow: var(--ring-firm);
	}
	@media (prefers-reduced-motion: no-preference) {
		.seg.on {
			animation: light var(--dur-2) var(--ease-out) both;
			animation-delay: calc(var(--i) * 25ms);
		}
		.bar {
			transition: width var(--dur-3) var(--ease-out);
		}
	}
	/* Dashboards build in (DESIGN.md): the first visit lights the segments one by one after the
	   card rises and grows the plain bar from the left; later visits draw them at once. */
	:global(html[data-build='in']) .seg.on {
		animation: light var(--dur-2) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data) + var(--i) * 35ms);
	}
	:global(html[data-build='in']) .bar {
		transform-origin: left;
		animation: grow-x var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data));
	}
	:global(html[data-build='still']) :is(.seg.on, .bar) {
		animation: none;
	}
	@keyframes grow-x {
		from {
			transform: scaleX(0);
		}
	}
	/* Segments light like a desk meter: a quick brighten from the left, no movement. */
	@keyframes light {
		from {
			opacity: 0.35;
		}
		to {
			opacity: 1;
		}
	}
</style>
