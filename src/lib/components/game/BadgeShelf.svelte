<script lang="ts">
	// Every badge as a compact tile under a heading per group. The plate follows the tier (job badges
	// use the job colour). Earned: full colour and the tier word. Not yet: a pale dashed outline and
	// the words "Not yet" (never a lock). Hidden: "?" and "Hidden". Wraps 3 across on a phone (4 from
	// 480px), never a sideways scroll. Picking a tile sets `picked`; the page shows that badge's
	// detail in the Sheet's pinned footer. Own badges only.
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, BADGE_GROUPS, TIERS, type Badge } from '#lib/badges.js';

	let { earned, picked = $bindable(null) }: { earned: string[]; picked?: string | null } = $props();
	const have = $derived(new Set(earned));
	const stateOf = (b: Badge) => (have.has(b.id) ? 'earned' : b.hidden ? 'hidden' : 'locked');
	const groups = $derived(
		BADGE_GROUPS.map((g) => ({
			...g,
			badges: BADGES.filter((b) => b.group === g.id),
			got: BADGES.filter((b) => b.group === g.id && have.has(b.id)).length
		})).filter((g) => g.badges.length)
	);
	const tierVar = (b: Badge) => `var(--game-${TIERS[b.tier].hue})`;
	const word = (b: Badge, st: string) =>
		st === 'earned' ? TIERS[b.tier].label : st === 'hidden' ? 'Hidden' : 'Not yet';
	const said = (st: string) =>
		st === 'earned' ? 'earned' : st === 'hidden' ? 'hidden' : 'not yet earned';
</script>

<div class="grid">
	{#each groups as g (g.id)}
		<section
			class="grp"
			style:--n={g.badges.length}
			aria-labelledby="bg-{g.id}"
			data-tour={g === groups[0] ? 'badges' : undefined}
		>
			<header class="gl">
				<h3 id="bg-{g.id}">{g.label}</h3>
				<small>{g.got} of {g.badges.length}</small>
			</header>
			<div class="row">
				{#each g.badges as b (b.id)}
					{@const st = stateOf(b)}
					<button
						type="button"
						class="tile {st}"
						class:on={picked === b.id}
						style:--t={tierVar(b)}
						aria-pressed={picked === b.id}
						aria-label="{st === 'hidden' ? 'Hidden badge' : b.name}, {TIERS[b.tier].label}, {said(
							st
						)}"
						onclick={() => (picked = b.id)}
						onfocus={() => (picked = b.id)}
					>
						<BadgeEmblem badge={b} state={st} size={48} />
						<span class="nm">{st === 'hidden' ? 'Hidden' : b.name}</span>
						<span class="tr">{word(b, st)}</span>
					</button>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	/* Each group is its own block: a heading (name, "n of m") over its tiles, which never split
		across a neighbour. Blocks fill the row; tiles wrap, they never scroll sideways. */
	.grid {
		display: flex;
		flex-wrap: wrap;
		gap: var(--gutter);
	}
	/* A block is as wide as its own tiles (n of them), so a group of five is one row of five, never
		four and one; blocks share what is left of the row by their size. */
	.grp {
		flex: var(--n) 1 calc(var(--n) * 4.9rem + var(--s-1) * (var(--n) - 1));
		max-width: 100%;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		break-inside: avoid;
	}
	.gl {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
		line-height: var(--lh-head);
	}
	.gl h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.gl small {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.9rem, 1fr));
		gap: var(--s-1);
	}
	@media (max-width: 719.98px) {
		.grp {
			flex: 1 1 100%;
		}
		.row {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 480px) and (max-width: 719.98px) {
		.row {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-h);
		min-width: 0;
		padding: var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: center;
		cursor: pointer;
		min-height: var(--tap);
		transition:
			background var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.tile:hover {
		background: var(--sf);
	}
	.tile.on {
		background: color-mix(in srgb, var(--t) 12%, var(--sf));
		--own-shadow: inset 0 0 0 2px var(--t);
		box-shadow: var(--own-shadow);
	}
	.tile:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 1px;
	}
	.nm {
		max-width: 100%;
		overflow-wrap: anywhere;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		min-height: 2.3em;
	}
	.tr {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--t);
	}
	.locked,
	.hidden {
		color: var(--ink2);
	}
	.locked .tr,
	.hidden .tr {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
