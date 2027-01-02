<script lang="ts">
	// What somebody earned since they last looked, on the Academy's home (docs/DESIGN.md "The earned
	// moment"): part of the page from the first paint, right under the one thing to do next, so it
	// covers nothing and moves nothing. A level leads, its badges draw themselves in beside it one
	// after another, and it stays for this visit or until it is closed. It counts as seen once it has
	// really been on the screen (`momentSeen`), so the next visit opens without it.
	import { untrack } from 'svelte';
	import { Button, IconButton } from '#lib/components/ui/index.js';
	import { BADGES } from '#lib/badges.js';
	import { plural } from '#lib/format.js';
	import { SEEN_MS } from '#lib/moment-spot.js';
	import { expand } from '#lib/motion.js';
	import { momentSeen } from '#lib/xp-rail.svelte.js';
	import { levelDef } from '#lib/xp.js';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';

	type Earned = { level: number | null; badges: string[]; xp: number };
	let { earned }: { earned: Earned | null } = $props();

	/** Emblems drawn; the rest are counted. */
	const SHOWN = 3;

	// Kept for the whole visit: once it counts as seen, a fresh read of the page has none.
	let kept = $state(untrack(() => earned));
	$effect(() => {
		if (earned) kept = earned;
	});
	let closed = $state(false);

	const level = $derived(kept?.level && kept.level > 1 ? levelDef(kept.level) : null);
	const badges = $derived(BADGES.filter((b) => kept?.badges.includes(b.id)));
	const open = $derived(!closed && (!!level || badges.length > 0));
	const rest = $derived(badges.length - SHOWN);
	const line = $derived.by(() => {
		if (level)
			return `${kept?.xp} XP so far${badges.length ? `, with ${plural(badges.length, 'new badge')}` : ''}.`;
		if (badges.length === 1) return badges[0].how;
		const names = badges.slice(0, 2).map((b) => b.name);
		const more = badges.length - names.length;
		return more ? `${names.join(', ')} and ${more} more.` : `${names.join(' and ')}.`;
	});

	let sent = false;
	function seen() {
		if (!sent) void momentSeen();
		sent = true;
	}
	/** Seen once it has been in view for a moment, not when the page opened above it. */
	function watch(node: HTMLElement) {
		let t: ReturnType<typeof setTimeout> | undefined;
		const io = new IntersectionObserver(
			([e]) => {
				clearTimeout(t);
				if (e.isIntersecting) t = setTimeout(seen, SEEN_MS);
			},
			{ threshold: 0.6 }
		);
		io.observe(node);
		return () => {
			clearTimeout(t);
			io.disconnect();
		};
	}
	function close() {
		seen();
		closed = true;
	}
</script>

{#if open}
	<section
		class="earned"
		aria-labelledby="earned-h"
		style:--g="var(--game-{level?.hue ?? 'gold'})"
		{@attach watch}
		out:expand
	>
		{#if level}<span class="mark"><LevelMark level={level.level} size={56} /></span>{/if}
		<div class="words" class:wide={!level}>
			<h2 id="earned-h">
				{#if level}Level {level.level}: {level.title}
				{:else if badges.length === 1}New badge: {badges[0].name}
				{:else}{badges.length} new badges{/if}
			</h2>
			<p>{line}</p>
		</div>
		<span class="x"><IconButton icon="close" label="Close" onclick={close} /></span>
		<div class="foot">
			{#if badges.length}
				<ul class="badges" aria-label="New badges">
					{#each badges.slice(0, SHOWN) as b, i (b.id)}
						<li style:--wait="{i * 140}ms">
							<BadgeEmblem badge={b} size={44} draw />
							<span class="visually-hidden">{b.name}</span>
						</li>
					{/each}
					{#if rest > 0}<li><span class="visually-hidden">and </span>+{rest}</li>{/if}
				</ul>
			{/if}
			<Button variant="quiet" size="sm" iconEnd="arrow-right" href="/my/learn/progress">
				Your progress
			</Button>
		</div>
	</section>
{/if}

<style>
	.earned {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--card-pad);
		border-radius: var(--r-lg);
		background: color-mix(in srgb, var(--g) 12%, var(--sf));
		box-shadow: var(--ring);
		min-width: 0;
	}
	/* Its own height in the home's column; the lead card beside it takes what is over. */
	.earned.earned {
		flex: none;
	}
	.mark {
		display: grid;
		animation: land var(--dur-3) var(--ease-spring) var(--dur-2) backwards;
	}
	.words {
		min-width: 0;
	}
	.words.wide {
		grid-column: 1 / 3;
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	p {
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.foot {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.badges {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.badges li {
		display: grid;
	}
	/* One after another: the rim draws, then the badge fills in. */
	.badges :global(.draw .rim) {
		animation-delay: var(--wait);
	}
	.badges :global(.draw .plate),
	.badges :global(.draw .glyph) {
		animation-delay: calc(var(--dur-count) + var(--wait));
	}
	@media (min-width: 640px) {
		.earned {
			grid-template-columns: auto minmax(0, 1fr) auto auto;
		}
		.foot {
			grid-column: 3;
			grid-row: 1;
			flex-wrap: nowrap;
		}
		.x {
			grid-column: 4;
			grid-row: 1;
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mark {
			animation: none;
		}
	}
</style>
