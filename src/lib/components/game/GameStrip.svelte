<script lang="ts">
	// The Academy home's game strip: your level with its XP gauge, your latest badges and Next up,
	// side by side and the full width, each panel stretching to the row's height. Your own
	// numbers only. A person at zero sees an invitation, never an empty bar.
	import { pluralWord } from '#lib/format.js';
	import Icon from '../Icon.svelte';
	import AvatarRing from './AvatarRing.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';
	import QuestList from './QuestList.svelte';
	import XpGauge from './XpGauge.svelte';
	import { BADGES, badgeById } from '#lib/badges.js';
	import { accentColor } from '#lib/rewards.js';
	import type { XpProfile } from '#lib/server/xp.js';

	let {
		xp,
		name = '',
		showNext = true
	}: {
		xp: Pick<XpProfile, 'total' | 'level' | 'reward' | 'earned' | 'quests'> & {
			facts: { sundays: number; lessons: number; trained: number };
		};
		name?: string;
		/** The Next up panel. The Academy home drops it: its lead card already says the next step. */
		showNext?: boolean;
	} = $props();
	const lv = $derived(xp.level.def);
	const colour = $derived(accentColor(xp.reward.accent, lv.level));
	// Latest earned, newest in registry order is a fair "latest" without stored dates.
	const latest = $derived(
		xp.earned
			.map((id) => badgeById(id)!)
			.reverse()
			.slice(0, 8)
	);
	const fresh = $derived(xp.total === 0);
	const hiddenLeft = $derived(
		BADGES.filter((b) => !b.hidden).length - xp.earned.filter((id) => !badgeById(id)?.hidden).length
	);
</script>

<section class="strip" aria-label="Your level, badges and next steps">
	<div class="panel level" style:--c={colour} data-tour="game-strip">
		<div class="who">
			{#if name}
				<AvatarRing
					{name}
					level={lv.level}
					accent={xp.reward.accent}
					frame={xp.reward.frame}
					size={72}
				/>
			{:else}
				<LevelMark level={lv.level} size={72} />
			{/if}
			<div class="ti">
				<p class="kick"><LevelMark level={lv.level} size={22} /> Level {lv.level}</p>
				<h2>{lv.title}</h2>
				<p class="blurb">{fresh ? 'Your first lesson or step starts the gauge.' : lv.blurb}</p>
			</div>
		</div>
		<ul class="stats">
			<li>
				<Icon name="calendar" size={18} /><strong>{xp.facts.sundays}</strong>
				{pluralWord(xp.facts.sundays, 'Sunday')} served
			</li>
			<li><Icon name="play" size={18} /><strong>{xp.facts.lessons}</strong> lessons done</li>
			<li><Icon name="medal" size={18} /><strong>{xp.facts.trained}</strong> jobs trained</li>
			<li>
				<Icon name="bolt" size={18} /><strong>{xp.earned.length}</strong> of {BADGES.length} badges
			</li>
		</ul>
		<XpGauge level={xp.level} {colour} />
	</div>

	<div class="panel">
		<div class="hd">
			<h3>Latest badges</h3>
			<a href="/my/learn/progress">All badges</a>
		</div>
		{#if latest.length}
			<ul class="badges">
				{#each latest as b (b.id)}
					<li>
						<BadgeEmblem badge={b} size={52} />
						<span>{b.name}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="inv">
				<Icon name="medal" size={20} />
				{hiddenLeft} badges to find. Your first lesson earns one.
			</p>
			<a class="go" href="/my/learn/paths">Start a lesson</a>
		{/if}
	</div>

	{#if showNext}
		<div class="panel">
			<div class="hd"><h3>Next up</h3></div>
			<QuestList quests={xp.quests} />
		</div>
	{/if}
</section>

<style>
	.strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter, var(--s-4));
		align-items: stretch;
	}
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--ln);
		min-width: 0;
	}
	.level {
		box-shadow:
			0 0 0 1px var(--ln),
			inset 0 3px 0 var(--c);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.ti {
		min-width: 0;
	}
	.kick {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		letter-spacing: 0.03em;
		text-transform: uppercase;
		color: var(--ink2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: 1.1;
	}
	.blurb {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.stats {
		list-style: none;
		margin: 0;
		padding: 0;
		flex: 1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		align-content: center;
	}
	.stats li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
		line-height: 1.2;
	}
	.stats strong {
		font-size: var(--t-base);
		font-variant-numeric: tabular-nums;
	}
	/* Phone: the level panel keeps the ring, the title and the gauge (the four counts are on
	   Progress); every panel is tighter. */
	@media (max-width: 719.98px) {
		.panel {
			gap: var(--s-3);
			padding: var(--s-4);
		}
		.stats {
			display: none;
		}
	}
	.hd {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.hd a {
		font-size: var(--t-sm);
		color: var(--acc);
		font-weight: 600;
		min-height: 24px;
	}
	.badges {
		list-style: none;
		margin: 0;
		padding: 0;
		flex: 1;
		display: grid;
		/* One row that fits: whatever would wrap is folded away behind "All badges". */
		grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
		grid-template-rows: auto;
		grid-auto-rows: 0;
		overflow: hidden;
		gap: 0 var(--s-3);
		align-content: start;
	}
	.badges li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-2);
		text-align: center;
		font-size: var(--t-sm);
		line-height: 1.2;
	}
	.go {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border-radius: var(--r-btn);
		box-shadow: inset 0 0 0 2px var(--acc);
		color: var(--acc);
		font-weight: 700;
		text-decoration: none;
	}
	.inv {
		margin: 0;
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		color: var(--ink2);
	}
</style>
