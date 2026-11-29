<script lang="ts">
	// Progress: your level, XP over time, every badge, where the XP came from and what your level
	// unlocks. Your own numbers only; there is no one to compare with here. docs/DESIGN.md "Game layer".
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import BadgeShelf from '#lib/components/game/BadgeShelf.svelte';
	import LevelCard from '#lib/components/game/LevelCard.svelte';
	import LevelLadder from '#lib/components/game/LevelLadder.svelte';
	import QuestList from '#lib/components/game/QuestList.svelte';
	import RewardsPicker from '#lib/components/game/RewardsPicker.svelte';
	import XpSources from '#lib/components/game/XpSources.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { BarChart, Card } from '#lib/components/ui/index.js';
	import { BADGES } from '#lib/badges.js';
	import { accentColor } from '#lib/rewards.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const lv = $derived(data.level.def);
	const colour = $derived(accentColor(data.reward.accent, lv.level));
	const open = BADGES.filter((b) => !b.hidden).length;
	const chart = $derived(
		data.history.map((h) => ({
			label: h.label,
			value: h.gained,
			text: h.gained ? `+${h.gained}` : '0',
			long: `${h.label}: ${h.gained} XP gained, ${h.total} XP in all`
		}))
	);
	const earnedCount = $derived(data.earned.length);
</script>

<Seo title="Academy progress" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/progress"
		lede="Your level, your badges and what they unlock. These are your numbers only."
	/>

	<div class="dash">
		<div class="s-5 m-12 dash-col">
			<Card title="Your level" pad="md" tone="sky">
				<LevelCard
					name={data.name}
					level={data.level}
					accent={data.reward.accent}
					frame={data.reward.frame}
					facts="{data.facts.sundays} Sundays served, {data.facts.lessons} lessons done, {data.facts
						.courses} courses finished, {earnedCount} of {BADGES.length} badges."
				/>
			</Card>
		</div>

		<div class="s-7 m-12 dash-col">
			<Card title="XP by month" pad="md">
				<BarChart
					data={chart}
					caption="XP gained each month over the last six months"
					unit={['XP', 'XP']}
					color={colour}
					solid
					height={150}
				/>
			</Card>
		</div>

		<div class="s-8 m-12 dash-col">
			<Card title="Badges" pad="md" figure="{earnedCount} of {BADGES.length}">
				<BadgeShelf earned={data.earned} />
				<p class="note">
					{open} badges are in plain view; the rest show themselves when you earn them.
				</p>
			</Card>
			<Card title="The levels" pad="md">
				<LevelLadder level={lv.level} />
			</Card>
		</div>

		<div class="s-4 m-12 dash-col">
			<Card title="Next up" pad="md">
				<QuestList quests={data.quests} />
			</Card>
			<Card title="Where your XP came from" pad="md" figure="{data.total} XP">
				<XpSources totals={data.totals} />
			</Card>
			<Card title="What your level unlocks" pad="md">
				<RewardsPicker
					name={data.name}
					level={lv.level}
					accent={data.reward.accent}
					frame={data.reward.frame}
					message={form?.message ?? ''}
				/>
			</Card>
		</div>
	</div>
</div>
