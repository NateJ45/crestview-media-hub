<script lang="ts">
	// The earned moment (docs/DESIGN.md "Game layer"): a level reached or a badge earned, shown
	// once, on an Academy page that has no place of its own for it (the home draws it as `Earned`
	// and Progress marks what is new: `momentPlace`, moment-place.ts). NON-BLOCKING: a compact card in
	// the moment dock (MomentDock: one overlay at a time, only after a quiet moment, never over
	// anything that can be pressed) that never takes focus and puts itself away after a few seconds,
	// on any navigation, scroll or press elsewhere, or on the close button. One that went before it
	// could be read is not marked seen: the home shows it. Several at once are ONE summary card (the
	// level, or the first badge, and a line counting the rest), all marked seen together. "Seen" is stored per person in D1 (the server derives the level and badges
	// itself; this only says "I have seen them"). It waits while a question form is open
	// (`[data-hold-moments]`, set by an exam or lesson check until it is marked) and carries a
	// small "Turn them off" link (the Celebrations switch on Progress). Under reduced motion it fades.
	import { afterNavigate } from '$app/navigation';
	import { momentSeen, setCelebrations } from '#lib/xp-rail.svelte.js';
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';
	import MomentDock from './MomentDock.svelte';
	import { badgeById, TIERS } from '#lib/badges.js';
	import { countAt } from '#lib/console.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { overlays } from '#lib/overlays.svelte.js';
	import { playSound } from '#lib/sound.js';
	import { toast } from '#lib/toast.svelte.js';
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
	let count = $state(0);
	let booted = false;
	const open = $derived(wanted && !gone);

	// Held while a question form is open: the moment claims its overlay only once none is.
	let held = $state(false);
	$effect(() => {
		if (!open) return;
		const check = () => (held = !!document.querySelector('[data-hold-moments]'));
		check();
		const mo = new MutationObserver(check);
		mo.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['data-hold-moments']
		});
		return () => mo.disconnect();
	});

	async function turnOff() {
		const ok = await setCelebrations(false);
		if (ok) {
			gone = true;
			toast.show({ message: 'Celebrations are off. Turn them back on in Progress.' });
		} else {
			toast.show({
				message: 'That did not save. You can turn them off in Progress.',
				tone: 'error'
			});
		}
	}

	function tween() {
		// Read once: someone who leaves while it counts takes the card, and its numbers, away.
		const total = xp;
		if (prefersReducedMotion()) {
			count = total;
			return;
		}
		const t0 = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - t0) / 900);
			count = countAt(total, t);
			if (t < 1) requestAnimationFrame(step);
		};
		count = 0;
		requestAnimationFrame(step);
	}

	async function finish(seen = true) {
		if (gone) return;
		gone = true;
		if (seen) await momentSeen();
	}

	// The sound and the count-up belong to the moment it is actually on screen.
	let played = false;
	$effect(() => {
		if (!open || overlays.visible !== 'moment' || played) return;
		played = true;
		if (hasLevel) {
			tween();
			playSound('ready');
		} else playSound('confirm');
	});

	// Any navigation after the card is up puts it away (the first one is the page it came with).
	afterNavigate(() => {
		if (!booted) {
			booted = true;
			return;
		}
		if (open && overlays.visible === 'moment') void finish();
	});
</script>

<MomentDock wanted={open && !held} ms={SHOW_MS} ondone={(seen) => void finish(seen)}>
	{#snippet mark()}
		{#if hasLevel && level}
			<span style:--g="var(--game-{levelDef(level).hue})">
				<LevelMark {level} size={44} label="Level {level}" />
			</span>
		{:else if leadBadge}
			<BadgeEmblem badge={leadBadge} size={44} draw />
		{/if}
	{/snippet}
	{#if hasLevel && level}
		{@const d = levelDef(level)}
		<p class="kick"><Icon name="bolt" size={16} /> Level up</p>
		<p class="h">Level {level}: {d.title}</p>
		<p class="line">
			<strong>{count}</strong> XP{#if more > 0}, {more}
				{more === 1 ? 'new badge' : 'new badges'}: <a href="/my/learn/progress">Progress</a>{/if}
		</p>
	{:else if leadBadge}
		<p class="kick"><Icon name="medal" size={16} /> New badge, {TIERS[leadBadge.tier].label}</p>
		<p class="h">{leadBadge.name}</p>
		<p class="line">
			{leadBadge.how}{#if more > 0}
				+ {more} more: <a href="/my/learn/progress">Progress</a>{/if}
		</p>
	{/if}
	<button class="off" type="button" onclick={() => void turnOff()}>
		Not enjoying these? Turn them off
	</button>
</MomentDock>

<style>
	.kick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.h {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.line {
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.line strong {
		color: var(--ink);
	}
	.line a {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.off {
		align-self: flex-start;
		margin: 0;
		padding: var(--s-h) 0;
		border: 0;
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
		text-decoration: underline;
		text-underline-offset: var(--s-h);
		text-align: left;
		cursor: pointer;
	}
	.off:hover {
		color: var(--ink);
	}
	.off:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
		border-radius: var(--r-sm);
	}
	@media (pointer: coarse) {
		.off {
			min-height: var(--tap);
		}
	}
</style>
