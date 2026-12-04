<script lang="ts">
	// The XP gauge: your XP counted up, a bar that fills to your place in this level, and the
	// words for what is left to the next one. The fill moves by transform only and the number
	// counts up over --dur-count; both start from where they were, so a new total glides rather
	// than snaps. Reduced motion: it just is. Words always sit beside the bar.
	import { onMount } from 'svelte';
	import { countAt } from '#lib/console.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import type { LevelInfo } from '#lib/xp.js';

	let { level, colour = 'var(--game-gold)' }: { level: LevelInfo; colour?: string } = $props();

	let shown = $state(0);
	let fill = $state(0);
	let mounted = false;
	let raf = 0;

	function run(from: number, to: number) {
		cancelAnimationFrame(raf);
		if (prefersReducedMotion() || from === to) {
			shown = to;
			return;
		}
		const t0 = performance.now();
		const span = 520;
		const step = (now: number) => {
			const t = Math.min(1, (now - t0) / span);
			shown = from + countAt(to - from, t);
			if (t < 1) raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
	}

	onMount(() => {
		mounted = true;
		last = level.xp;
		run(0, level.xp);
		// Next frame, so the fill starts empty and transitions in.
		requestAnimationFrame(() => (fill = level.fraction));
		return () => cancelAnimationFrame(raf);
	});

	let last = 0;
	$effect(() => {
		const xp = level.xp;
		const f = level.fraction;
		if (!mounted) return;
		fill = f;
		if (xp !== last) {
			run(last, xp);
			last = xp;
		}
	});

	const words = $derived(
		level.next
			? `${level.toNext} XP to ${level.next.title}, level ${level.next.level}`
			: 'Top level reached'
	);
</script>

<div
	class="gauge"
	style:--c={colour}
	role="progressbar"
	aria-label="XP in this level"
	aria-valuemin={0}
	aria-valuemax={level.span || 1}
	aria-valuenow={level.next ? level.into : 1}
	aria-valuetext="{level.xp} XP. {words}"
>
	<p class="top">
		<strong class="xp"><span class="n">{shown}</span> XP</strong>
		<span class="to">{words}</span>
	</p>
	<div class="track" aria-hidden="true">
		<div class="fill" style:transform="scaleX({fill})"></div>
	</div>
</div>

<style>
	.gauge {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.top {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
	}
	.xp {
		font-size: var(--t-xl);
		line-height: var(--lh-none);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.to {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.track {
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		width: 100%;
		border-radius: var(--r-pill);
		background: var(--c);
		transform-origin: left center;
		transition: transform var(--dur-count) var(--ease-out);
		transition-property: transform;
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
</style>
