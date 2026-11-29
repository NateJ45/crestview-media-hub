<script lang="ts">
	// The earned moment (docs/DESIGN.md "Game layer"): a level reached or a badge earned, shown
	// once. A short console-style card: a press sweep across it, the XP counting up, the emblem
	// drawing in, an optional sound if sounds are on. "Seen" is stored per person in D1 (the
	// server derives the level and badges itself; this only says "I have seen them"). Under
	// reduced motion it fades or just appears. Calm: nothing here ever expires or counts down.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';
	import { badgeById, TIERS } from '#lib/badges.js';
	import { countAt } from '#lib/console.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';
	import { levelDef } from '#lib/xp.js';

	let { level, badges, xp }: { level: number | null; badges: string[]; xp: number } = $props();

	type Item = { kind: 'level'; level: number } | { kind: 'badge'; id: string };
	// A person with lots of past work (day one) sees the level and a few badges; the rest are
	// counted in a line and waiting on the Progress tab, all marked seen together.
	const known = $derived(badges.filter((id) => badgeById(id)));
	const MAX_BADGES = 3;
	const more = $derived(Math.max(0, known.length - MAX_BADGES));
	const items = $derived<Item[]>([
		...(level && level > 1 ? [{ kind: 'level' as const, level }] : []),
		...known.slice(0, MAX_BADGES).map((id) => ({ kind: 'badge' as const, id }))
	]);

	let index = $state(0);
	let gone = $state(false);
	let dlg = $state<HTMLDialogElement>();
	let count = $state(0);
	const current = $derived(items[index]);
	const open = $derived(!gone && items.length > 0);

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

	$effect(() => {
		if (open && dlg && !dlg.open) dlg.showModal();
	});
	$effect(() => {
		const c = current;
		if (!c) return;
		if (c.kind === 'level') {
			tween();
			playSound('ready');
		} else playSound('confirm');
	});

	async function finish() {
		gone = true;
		dlg?.close();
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

	function next() {
		if (index + 1 < items.length) index += 1;
		else void finish();
	}

	onMount(() => () => dlg?.close());
</script>

{#if open && current}
	<dialog
		bind:this={dlg}
		class="moment"
		aria-labelledby="moment-h"
		oncancel={(e) => {
			e.preventDefault();
			void finish();
		}}
	>
		{#key index}
			<div class="card">
				<span class="sweep" aria-hidden="true"></span>
				{#if current.kind === 'level'}
					{@const d = levelDef(current.level)}
					<p class="kick"><Icon name="bolt" size={18} /> Level up</p>
					<div class="mark" style:--g="var(--game-{d.hue})">
						<LevelMark level={current.level} size={112} label="Level {current.level}" />
					</div>
					<h2 id="moment-h">Level {current.level}: {d.title}</h2>
					<p class="line">{d.blurb}</p>
					<p class="xp"><strong>{count}</strong> XP so far</p>
				{:else}
					{@const b = badgeById(current.id)!}
					<p class="kick"><Icon name="medal" size={18} /> New badge, {TIERS[b.tier].label}</p>
					<div class="mark">
						<BadgeEmblem badge={b} size={112} draw />
					</div>
					<h2 id="moment-h">{b.name}</h2>
					<p class="line">{b.how}</p>
				{/if}
				{#if more > 0 && index + 1 === items.length}
					<p class="line">
						{more} more {more === 1 ? 'badge is' : 'badges are'} waiting on your
						<a href="/my/learn/progress">Progress page</a>.
					</p>
				{/if}
				<div class="acts">
					<button class="go" type="button" onclick={next}>
						{index + 1 < items.length ? `Next (${index + 1} of ${items.length})` : 'Lovely'}
					</button>
				</div>
			</div>
		{/key}
	</dialog>
{/if}

<style>
	.moment {
		border: 0;
		padding: 0;
		background: transparent;
		color: var(--ink);
		max-width: min(92vw, 26rem);
		width: 100%;
		margin: auto;
	}
	.moment::backdrop {
		background: var(--scrim);
		animation: m-fade var(--dur-2) var(--ease-out) both;
	}
	.card {
		position: relative;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-8) var(--s-6) var(--s-6);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--ln);
		text-align: center;
		animation: m-rise 260ms var(--ease-out) both;
	}
	.kick {
		margin: 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--ink2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: 1.15;
	}
	.line {
		margin: 0;
		color: var(--ink2);
	}
	.xp {
		margin: 0;
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
	}
	.xp strong {
		color: var(--ink);
		font-size: var(--t-lg);
	}
	.acts {
		margin-top: var(--s-2);
	}
	.go {
		min-height: 44px;
		padding: 0 var(--s-6);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--acc);
		color: #fff;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.go:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 3px;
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
		animation: m-sweep 700ms 120ms var(--ease-in-out) both;
	}
	@keyframes m-fade {
		from {
			opacity: 0;
		}
	}
	@keyframes m-rise {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.98);
		}
	}
	@keyframes m-sweep {
		to {
			transform: translateX(110%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card {
			animation: m-fade 160ms linear both;
		}
		.sweep {
			display: none;
		}
		.moment::backdrop {
			animation: none;
		}
	}
</style>
