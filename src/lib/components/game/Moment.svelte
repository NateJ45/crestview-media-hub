<script lang="ts">
	// The earned moment (docs/DESIGN.md "Game layer"): a level reached or a badge earned, shown
	// once. NON-BLOCKING: a small card that slides in at the top corner, never takes focus,
	// covers nothing you are doing, and puts itself away after a few seconds (a hover or focus
	// inside pauses the timer), on any navigation, or on the close button. A day-one catch-up
	// is ONE summary card (the level, or the first badge, and a line counting the rest), all
	// marked seen together. "Seen" is stored per person in D1 (the server derives the level and
	// badges itself; this only says "I have seen them"). Under reduced motion it fades.
	import { onMount } from 'svelte';
	import { afterNavigate, invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';
	import { badgeById, TIERS } from '#lib/badges.js';
	import { countAt } from '#lib/console.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';
	import { levelDef } from '#lib/xp.js';

	let { level, badges, xp }: { level: number | null; badges: string[]; xp: number } = $props();

	const SHOW_MS = 7000;
	const known = $derived(badges.filter((id) => badgeById(id)));
	const hasLevel = $derived(!!level && level > 1);
	// The lead is the level if there is one, else the first badge; everything else is counted.
	const leadBadge = $derived(hasLevel ? null : (badgeById(known[0] ?? '') ?? null));
	const more = $derived(Math.max(0, known.length - (hasLevel ? 0 : 1)));
	const wanted = $derived(hasLevel || !!leadBadge);

	let gone = $state(false);
	let paused = $state(false);
	let count = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let booted = false;
	const open = $derived(wanted && !gone);

	function tween() {
		if (prefersReducedMotion()) {
			count = xp;
			return;
		}
		const t0 = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - t0) / 900);
			count = countAt(xp, t);
			if (t < 1) requestAnimationFrame(step);
		};
		count = 0;
		requestAnimationFrame(step);
	}

	async function finish() {
		if (gone) return;
		gone = true;
		clearTimeout(timer);
		try {
			await fetch('/my/learn/xp', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ seen: true })
			});
			await invalidate('rota:data');
		} catch {
			// Not saved: it will show again next time, which is harmless.
		}
	}

	function arm() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (paused) arm();
			else void finish();
		}, SHOW_MS);
	}

	$effect(() => {
		if (!open) return;
		if (hasLevel) {
			tween();
			playSound('ready');
		} else playSound('confirm');
		arm();
		return () => clearTimeout(timer);
	});

	// Any navigation after the card is up puts it away (the first one is the page it came with).
	afterNavigate(() => {
		if (!booted) {
			booted = true;
			return;
		}
		if (open) void finish();
	});
	onMount(() => () => clearTimeout(timer));
</script>

{#if open}
	<aside
		class="moment"
		data-tour-blocker
		role="status"
		aria-live="polite"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
	>
		<span class="sweep" aria-hidden="true"></span>
		<div class="mark">
			{#if hasLevel && level}
				<span style:--g="var(--game-{levelDef(level).hue})">
					<LevelMark {level} size={64} label="Level {level}" />
				</span>
			{:else if leadBadge}
				<BadgeEmblem badge={leadBadge} size={64} draw />
			{/if}
		</div>
		<div class="words">
			{#if hasLevel && level}
				{@const d = levelDef(level)}
				<p class="kick"><Icon name="bolt" size={16} /> Level up</p>
				<p class="h">Level {level}: {d.title}</p>
				<p class="line"><strong>{count}</strong> XP so far</p>
			{:else if leadBadge}
				<p class="kick"><Icon name="medal" size={16} /> New badge, {TIERS[leadBadge.tier].label}</p>
				<p class="h">{leadBadge.name}</p>
				<p class="line">{leadBadge.how}</p>
			{/if}
			{#if more > 0}
				<p class="line">
					{hasLevel ? '' : '+ '}{more}
					{hasLevel ? (more === 1 ? 'new badge' : 'new badges') : 'more'} on your
					<a href="/my/learn/progress">Progress page</a>.
				</p>
			{/if}
		</div>
		<button class="x" type="button" aria-label="Dismiss" onclick={() => void finish()}>
			<Icon name="close" size={18} />
		</button>
		<span class="bar" aria-hidden="true" style:--ms="{SHOW_MS}ms" class:paused></span>
	</aside>
{/if}

<style>
	.moment {
		position: fixed;
		z-index: 40;
		top: calc(var(--rail-h, 56px) + var(--s-3));
		right: var(--s-3);
		left: var(--s-3);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-4);
		max-width: 26rem;
		margin-left: auto;
		padding: var(--s-4) var(--s-3) var(--s-4) var(--s-4);
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow:
			0 0 0 1px var(--ln),
			var(--e-3, 0 12px 32px rgb(0 0 0 / 0.28));
		color: var(--ink);
		animation: m-slide 320ms var(--ease-out) both;
	}
	@media (min-width: 1024px) {
		.moment {
			top: calc(var(--rail-h, 56px) + var(--s-4));
			right: var(--s-5);
			left: auto;
			width: 26rem;
		}
	}
	.mark {
		display: grid;
		place-items: center;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.words p {
		margin: 0;
	}
	.kick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--ink2);
	}
	.h {
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.25;
	}
	.line {
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.line strong {
		color: var(--ink);
	}
	.x {
		align-self: start;
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		margin: calc(-1 * var(--s-2)) 0 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	.x:hover {
		background: var(--sf2);
	}
	.x:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.sweep {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: linear-gradient(
			100deg,
			transparent 30%,
			color-mix(in srgb, var(--sky) 22%, transparent),
			transparent 70%
		);
		transform: translateX(-110%);
		animation: m-sweep 700ms 200ms var(--ease-in-out) both;
	}
	/* The time left, drawn as a thin line that runs out; hovering holds it. */
	.bar {
		position: absolute;
		inset: auto 0 0 0;
		height: 3px;
		background: var(--acc);
		transform-origin: left;
		animation: m-run var(--ms) linear both;
	}
	.bar.paused {
		animation-play-state: paused;
	}
	@keyframes m-slide {
		from {
			opacity: 0;
			transform: translateY(-12px) scale(0.98);
		}
	}
	@keyframes m-sweep {
		to {
			transform: translateX(110%);
		}
	}
	@keyframes m-run {
		to {
			transform: scaleX(0);
		}
	}
	@keyframes m-fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.moment {
			animation: m-fade 160ms linear both;
		}
		.sweep,
		.bar {
			display: none;
		}
	}
</style>
