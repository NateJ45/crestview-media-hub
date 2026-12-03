<script lang="ts">
	// The foot of the All badges sheet: the badge you pressed, its tier, whether it is yours, how
	// to earn it and, where there is a count, how far along you are. Calm for a badge not yet
	// earned ("Not yet"), never a lock. Your own numbers only.
	import BadgeEmblem from '#lib/components/game/BadgeEmblem.svelte';
	import { TIERS, type Badge } from '#lib/badges.js';

	let {
		badge: sel,
		state: selState,
		goal: selGoal = null
	}: {
		badge: Badge | null;
		state: 'earned' | 'locked' | 'hidden';
		goal?: { have: number; need: number; unit: string } | null;
	} = $props();
</script>

<div class="detail" role="status" aria-live="polite">
	{#if sel}
		<BadgeEmblem badge={sel} state={selState} size={44} />
		<div class="dtext">
			<p class="dname">
				<strong>{selState === 'hidden' ? 'Hidden badge' : sel.name}</strong>
				<span>
					{TIERS[sel.tier].label}, {selState === 'earned'
						? 'Earned'
						: selState === 'hidden'
							? 'Hidden'
							: 'Not yet'}
				</span>
			</p>
			<p class="dhow">
				{selState === 'hidden' ? 'Keep going and it will show itself.' : sel.how}
			</p>
			{#if selGoal && selState !== 'earned'}
				<div class="dgoal">
					<div
						class="dbar"
						role="progressbar"
						aria-label="{sel.name}: {selGoal.have} of {selGoal.need} {selGoal.unit}"
						aria-valuemin={0}
						aria-valuemax={selGoal.need}
						aria-valuenow={selGoal.have}
					>
						<span style:width="{Math.round((selGoal.have / selGoal.need) * 100)}%"></span>
					</div>
					<span class="dn">{selGoal.have} of {selGoal.need} {selGoal.unit}</span>
				</div>
			{/if}
		</div>
	{:else}
		<p class="dhow">Pick a badge to see how to earn it.</p>
	{/if}
</div>

<style>
	.detail {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		width: 100%;
		min-width: 0;
		color: var(--ink2);
	}
	.dtext {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.dtext p,
	.detail > p {
		margin: 0;
	}
	.dname {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-2);
		font-size: var(--t-sm);
	}
	.dname strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.dhow {
		font-size: var(--t-sm);
		line-height: var(--lh-head);
	}
	.dgoal {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.dbar {
		flex: 1;
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--ln2);
		overflow: hidden;
	}
	.dbar span {
		display: block;
		height: 100%;
		border-radius: var(--r-pill);
		background: var(--acc);
	}
	.dn {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
</style>
