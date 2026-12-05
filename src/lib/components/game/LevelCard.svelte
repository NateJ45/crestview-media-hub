<script lang="ts">
	// The Progress tab's level panel: ring, title, XP gauge and a line of your own totals.
	import AvatarRing from './AvatarRing.svelte';
	import XpGauge from './XpGauge.svelte';
	import { accentColor, type AccentId, type FrameId } from '#lib/rewards.js';
	import { MAX_LEVEL, type LevelInfo } from '#lib/xp.js';

	let {
		name,
		level,
		accent,
		frame,
		facts
	}: {
		name: string;
		level: LevelInfo;
		accent: AccentId;
		frame: FrameId;
		/** One line of totals under the bar; left out where the page shows them as figures. */
		facts?: string;
	} = $props();
	const colour = $derived(accentColor(accent, level.def.level));
</script>

<div class="lvl">
	<div class="who">
		<AvatarRing {name} level={level.def.level} {accent} {frame} size={56} />
		<div>
			<p class="kick">Level {level.def.level} of {MAX_LEVEL}</p>
			<h2>{level.def.title}</h2>
			<p class="small">{level.def.blurb}</p>
			<p class="small to">
				{level.next ? `${level.toNext} XP to ${level.next.title}` : 'Top level'}
			</p>
		</div>
	</div>
	<XpGauge {level} {colour} />
	{#if facts}<p class="small facts">{facts}</p>{/if}
</div>

<style>
	@media (max-width: 479.98px) {
		.facts {
			display: none;
		}
	}
	.lvl {
		flex: 1;
		justify-content: space-between;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.kick {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
		color: var(--ink2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: var(--lh-tight);
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.to {
		color: var(--ink);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
</style>
