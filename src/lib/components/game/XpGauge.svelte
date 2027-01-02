<script lang="ts">
	// The XP gauge: how far you are into this level ("60 of 300 XP to level 6"), the same share on a
	// bar, and your XP in all beside it. Both are drawn from the real numbers on the server: it used to
	// start at 0 and count up once the page had woken, so "0 XP" beside "Level 5" was the first thing
	// somebody read. Only a change moves: the number counts and the fill glides from where it was, and a
	// new level starts its own count. Reduced motion: it just is. Words always sit beside the bar.
	import { onDestroy, untrack } from 'svelte';
	import { countAt } from '#lib/console.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import type { LevelInfo } from '#lib/xp.js';

	let { level, colour = 'var(--game-gold)' }: { level: LevelInfo; colour?: string } = $props();

	/** What the big number counts: XP into this level; at the top level, all of it. */
	const part = (l: LevelInfo) => (l.next ? l.into : l.xp);
	let shown = $state(untrack(() => part(level)));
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

	let last = untrack(() => part(level));
	let at = untrack(() => level.def.level);
	$effect(() => {
		const to = part(level);
		const lv = level.def.level;
		if (to !== last || lv !== at) run(lv === at ? last : 0, to);
		last = to;
		at = lv;
	});
	onDestroy(() => {
		if (raf) cancelAnimationFrame(raf);
	});

	const words = $derived(
		level.next ? `of ${level.span} XP to level ${level.next.level}` : 'XP, top level reached'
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
	aria-valuetext="{part(level)} {words}{level.next ? `. ${level.xp} XP in all` : ''}"
>
	<p class="top">
		<span class="now"><strong class="xp">{shown}</strong> {words}</span>
		{#if level.next}<span class="to">{level.xp} XP in all</span>{/if}
	</p>
	<div class="track" aria-hidden="true">
		<div class="fill" style:transform="scaleX({level.fraction})"></div>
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
	.now {
		font-weight: var(--w-semi);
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
