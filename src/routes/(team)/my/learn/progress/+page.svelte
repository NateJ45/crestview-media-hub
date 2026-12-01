<script lang="ts">
	// Progress: your level, XP over time, every badge, where the XP came from and what your level
	// unlocks. Your own numbers only; there is no one to compare with here. docs/DESIGN.md "Game layer".
	import { plural } from '#lib/format.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import BadgeShelf from '#lib/components/game/BadgeShelf.svelte';
	import CloseToEarning from '#lib/components/game/CloseToEarning.svelte';
	import Fold from '#lib/components/game/Fold.svelte';
	import LevelCard from '#lib/components/game/LevelCard.svelte';
	import LevelLadder from '#lib/components/game/LevelLadder.svelte';
	import QuestList from '#lib/components/game/QuestList.svelte';
	import RewardsPicker from '#lib/components/game/RewardsPicker.svelte';
	import XpSources from '#lib/components/game/XpSources.svelte';
	import YourYear from '#lib/components/team/YourYear.svelte';
	import LearningRhythm from '#lib/components/courses/LearningRhythm.svelte';
	import Milestones from '#lib/components/courses/Milestones.svelte';
	import ThanksList from '#lib/components/thanks/ThanksList.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { BarChart, Card } from '#lib/components/ui/index.js';
	import { BADGES } from '#lib/badges.js';
	import { accentColor } from '#lib/rewards.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const lv = $derived(data.level.def);
	const colour = $derived(accentColor(data.reward.accent, lv.level));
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
		<div class="s-4 m-12 dash-col">
			<Card tour="level-card" title="Your level" pad="md" tone="sky">
				<LevelCard
					name={data.name}
					level={data.level}
					accent={data.reward.accent}
					frame={data.reward.frame}
					facts="{plural(data.facts.sundays, 'Sunday')}, {plural(
						data.facts.lessons,
						'lesson'
					)}, {plural(data.facts.courses, 'course')}, {earnedCount} of {BADGES.length} badges."
				/>
			</Card>
		</div>

		<div class="s-5 m-12 dash-col">
			<Card title="XP by month" pad="md">
				<BarChart
					data={chart}
					caption="XP gained each month over the last six months"
					unit={['XP', 'XP']}
					color={colour}
					solid
					height={120}
				/>
			</Card>
		</div>

		<div class="s-3 m-12 dash-col">
			<Card tour="next-quests" title="Next up" pad="md">
				<QuestList quests={data.quests} compact />
			</Card>
		</div>

		{#if data.year}
			<div class="s-12" id="year"><YourYear year={data.year} today={data.today} open /></div>
		{/if}

		<!-- Your learning rhythm and milestones (they sat under the courses until 2026-11-30). -->
		{#if data.learning?.hasCourses}
			<div class="s-6 m-12 dash-col" id="learning">
				<LearningRhythm
					weeks={data.learning.rhythm.weeks}
					words={data.learning.rhythm.words}
					teamMonth={data.learning.teamMonth}
				/>
			</div>
			<div class="s-6 m-12 dash-col">
				<Milestones items={data.learning.milestones} show={3} />
			</div>
		{/if}

		{#if data.thanks}
			<div class="s-12" id="thanks">
				<Card
					title="Thanks from your coordinators"
					sem="helped"
					pad="md"
					figure={data.thanks.length || undefined}
				>
					<ThanksList thanks={data.thanks} />
				</Card>
			</div>
		{/if}

		<div class="s-12">
			<Card label="The levels" pad="md">
				<LevelLadder level={lv.level} />
			</Card>
		</div>

		<div class="s-12">
			<Card title="Badges" pad="md" figure="{earnedCount} of {BADGES.length}">
				<CloseToEarning goals={data.close.slice(0, 3)} />
				<Fold label="All {BADGES.length} badges">
					<BadgeShelf earned={data.earned} />
				</Fold>
			</Card>
		</div>

		<div class="s-6 m-12 dash-col">
			<Card tour="rewards" title="What your level unlocks" pad="md">
				<Fold label="Choose your ring and accent">
					<RewardsPicker
						name={data.name}
						level={lv.level}
						accent={data.reward.accent}
						frame={data.reward.frame}
						message={form?.message ?? ''}
					/>
				</Fold>
			</Card>
		</div>

		<div class="s-6 m-12 dash-col">
			<Card title="Where your XP came from" pad="md" figure="{data.total} XP">
				<Fold label="See where it came from">
					<XpSources totals={data.totals} />
				</Fold>
			</Card>
		</div>
	</div>
</div>
