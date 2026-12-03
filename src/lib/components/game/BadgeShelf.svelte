<script lang="ts">
	// Every badge as a compact tile under a heading line per group (plain surface, a hairline between
	// groups, no wells): an emblem (the plate follows the tier,
	// job badges use the job's colour), the name, and the tier as a coloured word with a check or
	// a lock. A group never splits across rows. How to earn a
	// badge is in one shared detail panel that follows click or keyboard focus (also on touch),
	// not printed on every tile. Own badges only.
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, BADGE_GROUPS, TIERS, type Badge } from '#lib/badges.js';
	import { rise } from '#lib/motion.js';

	let { earned, start = null }: { earned: string[]; start?: string | null } = $props();
	const have = $derived(new Set(earned));
	const stateOf = (b: Badge) => (have.has(b.id) ? 'earned' : b.hidden ? 'hidden' : 'locked');
	const groups = $derived(
		BADGE_GROUPS.map((g) => ({
			...g,
			badges: BADGES.filter((b) => b.group === g.id),
			got: BADGES.filter((b) => b.group === g.id && have.has(b.id)).length
		})).filter((g) => g.badges.length)
	);

	// Opens on the latest badge you earned (the newest in registry order), never an empty prompt.
	// svelte-ignore state_referenced_locally
	let picked = $state<string | null>(
		[...earned].reverse().find((id) => BADGES.some((b) => b.id === id)) ?? null
	);
	const sel = $derived(BADGES.find((b) => b.id === picked) ?? null);
	const selState = $derived(sel ? stateOf(sel) : 'locked');
	const tierVar = (b: Badge) => `var(--game-${TIERS[b.tier].hue})`;
</script>

<div class="shelf">
	<div class="detail" role="status" aria-live="polite">
		{#key picked}
			<div class="dp" in:rise={{ duration: 180, y: 4 }}>
				{#if sel}
					<BadgeEmblem badge={sel} state={selState} size={44} />
					<p>
						<strong>{selState === 'hidden' ? 'Hidden badge' : sel.name}</strong>
						<span>
							{selState === 'hidden' ? 'Keep going and it will show itself.' : sel.how}
						</span>
					</p>
					<span class="st" style:--t={tierVar(sel)}>
						{#if selState === 'earned'}<Icon name="check" size={14} stroke={2.6} /> Earned{:else if selState === 'locked'}<Icon
								name="lock"
								size={14}
							/> Not yet{:else}<Icon name="help" size={14} /> Hidden{/if}, {TIERS[sel.tier].label}
					</span>
				{:else}
					<Icon name="medal" size={20} />
					<p><span>Pick a badge to see how to earn it.</span></p>
				{/if}
			</div>
		{/key}
	</div>

	<div class="grid">
		{#each groups as g (g.id)}
			<section
				class="grp"
				style:--n={g.badges.length}
				aria-labelledby="bg-{g.id}"
				data-tour={g === groups[0] ? 'badges' : undefined}
			>
				<header class="gl">
					<strong id="bg-{g.id}">{g.label}</strong>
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
							aria-label="{st === 'hidden' ? 'Hidden badge' : b.name}, {TIERS[b.tier]
								.label}, {st === 'earned' ? 'earned' : st === 'hidden' ? 'hidden' : 'not yet'}"
							onclick={() => (picked = b.id)}
							onfocus={() => (picked = b.id)}
						>
							<BadgeEmblem badge={b} state={st} size={48} />
							<span class="nm">{st === 'hidden' ? 'Hidden' : b.name}</span>
							<span class="tr">
								{#if st === 'earned'}<Icon
										name="check"
										size={12}
										stroke={2.8}
									/>{:else if st === 'locked'}<Icon
										name="lock"
										size={12}
										stroke={2.4}
									/>{:else}<Icon name="help" size={12} stroke={2.4} />{/if}
								{TIERS[b.tier].label}
							</span>
						</button>
					{/each}
				</div>
			</section>
		{/each}
	</div>
</div>

<style>
	.shelf {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.detail {
		min-height: 64px;
		display: flex;
		align-items: center;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.dp {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-width: 0;
		color: var(--ink2);
	}
	.dp p {
		margin: 0;
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: var(--lh-head);
		font-size: var(--t-sm);
	}
	.dp strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.st {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--t, var(--ink2));
	}
	/* Each group is its own block: a header (name, "n of m") over its tiles, which never split
		across a neighbour. Blocks fill the row; on a phone each block's tiles scroll sideways. */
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
	.gl strong {
		font-size: var(--t-sm);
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
		.row {
			grid-auto-flow: column;
			grid-template-columns: none;
			grid-auto-columns: 5.4rem;
			overflow-x: auto;
			scrollbar-width: none;
			mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
		}
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: center;
		cursor: pointer;
		min-height: 44px;
		transition:
			background var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.tile:hover {
		background: var(--sf2);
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
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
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
