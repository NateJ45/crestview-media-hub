<script lang="ts">
	// Every badge as a compact tile in one flowing grid: an emblem (the plate follows the tier,
	// job badges use the job's colour), the name, and the tier as a coloured word with a check or
	// a lock. Group names run inline as small cells, so no row is left half empty. How to earn a
	// badge is in one shared detail panel that follows click or keyboard focus (also on touch),
	// not printed on every tile. Own badges only.
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, BADGE_GROUPS, TIERS, type Badge } from '#lib/badges.js';
	import { rise } from '#lib/motion.js';

	let { earned }: { earned: string[] } = $props();
	const have = $derived(new Set(earned));
	const stateOf = (b: Badge) => (have.has(b.id) ? 'earned' : b.hidden ? 'hidden' : 'locked');
	const groups = $derived(
		BADGE_GROUPS.map((g) => ({
			...g,
			badges: BADGES.filter((b) => b.group === g.id),
			got: BADGES.filter((b) => b.group === g.id && have.has(b.id)).length
		})).filter((g) => g.badges.length)
	);

	let picked = $state<string | null>(null);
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
			<div class="grp">
				<div class="gl" role="presentation">
					<strong>{g.label}</strong>
					<small>{g.got} of {g.badges.length}</small>
				</div>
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
			</div>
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
		box-shadow: inset 0 0 0 1px var(--ln);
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
		line-height: 1.25;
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
		gap: 3px;
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--t, var(--ink2));
	}
	/* Wide: one flowing grid (the group cells and rows dissolve into it). Phone: one sideways row per group. */
	.grp,
	.row {
		display: contents;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr));
		gap: var(--s-2);
	}
	@media (max-width: 47.99rem) {
		.grid {
			display: flex;
			flex-direction: column;
			gap: var(--s-2);
		}
		.grid .grp {
			display: block;
		}
		.grid .gl {
			flex-direction: row;
			align-items: baseline;
			gap: var(--s-2);
			border-left: 0;
			padding: 0 0 2px;
			min-height: 0;
		}
		.grid .row {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: 5.4rem;
			gap: var(--s-1);
			overflow-x: auto;
			scrollbar-width: none;
			mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
		}
	}
	@media (min-width: 70rem) {
		.grid {
			grid-template-columns: repeat(auto-fill, minmax(5.2rem, 1fr));
		}
	}
	.gl {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding-left: var(--s-3);
		border-left: 3px solid var(--ln2);
		line-height: 1.2;
		min-height: 48px;
	}
	.gl strong {
		font-size: var(--t-sm);
	}
	.gl small {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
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
		box-shadow: inset 0 0 0 2px var(--t);
	}
	.tile:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 1px;
	}
	.nm {
		font-size: var(--t-xs);
		font-weight: 600;
		line-height: 1.15;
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
		gap: 2px;
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--t);
	}
	.locked,
	.hidden {
		color: var(--ink2);
	}
	.locked .tr,
	.hidden .tr {
		color: var(--ink2);
		font-weight: 600;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
