<script lang="ts">
	// Progress: your level, what is close, the badges you hold (the full set in a sheet), your year
	// as a sentence until there is a pattern to draw, then XP and what your level unlocks. Your own
	// numbers only; there is no one to compare with here. docs/DESIGN.md "Game layer".
	import { enhance } from '$app/forms';
	import { plural } from '#lib/format.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import BadgeDetail from '#lib/components/game/BadgeDetail.svelte';
	import BadgeRow from '#lib/components/game/BadgeRow.svelte';
	import BadgeShelf from '#lib/components/game/BadgeShelf.svelte';
	import CloseToEarning from '#lib/components/game/CloseToEarning.svelte';
	import Fold from '#lib/components/game/Fold.svelte';
	import LevelCard from '#lib/components/game/LevelCard.svelte';
	import LevelsFold from '#lib/components/game/LevelsFold.svelte';
	import QuietText from '#lib/components/game/QuietText.svelte';
	import QuestList from '#lib/components/game/QuestList.svelte';
	import RewardsPicker from '#lib/components/game/RewardsPicker.svelte';
	import XpSources from '#lib/components/game/XpSources.svelte';
	import YourYear from '#lib/components/team/YourYear.svelte';
	import LearningRhythm from '#lib/components/courses/LearningRhythm.svelte';
	import Milestones from '#lib/components/courses/Milestones.svelte';
	import ThanksList from '#lib/components/thanks/ThanksList.svelte';
	import { onMount, untrack } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import WhatsDone from '#lib/components/academy/WhatsDone.svelte';
	import {
		BarChart,
		Button,
		Card,
		KpiStrip,
		ListRow,
		SettingRow,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import { BADGES, badgeById } from '#lib/badges.js';
	import { SEEN_MS } from '#lib/moment-spot.js';
	import { momentSeen, setCelebrations, xpRailStore } from '#lib/xp-rail.svelte.js';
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
	// The headline figures, as one band beside the level. Nothing yet is a dash and a calm word.
	const fig = (n: number, label: string, sem: string, href?: string) => ({
		label,
		value: n,
		sem,
		href,
		pending: !n,
		hint: n ? undefined : 'None yet'
	});
	const figures = $derived([
		fig(data.facts.sundays, 'Sundays served', 'schedule'),
		fig(data.facts.lessons, 'Lessons done', 'learning', '/my/learn/library?kind=course'),
		fig(data.facts.courses, 'Courses passed', 'courses', '/my/learn/library?kind=course'),
		{ label: 'Badges', value: earnedCount, sem: 'progress', hint: `of ${BADGES.length}` }
	]);

	// Badges: the earned ones sit on the page; the whole set opens in a sheet.
	let lookOpen = $state(false);
	let allOpen = $state(false);
	let picked = $state<string | null>(null);
	const openAll = (id: string | null = null) => {
		// Opens on the badge you pressed, else the latest one you earned, else nothing picked.
		picked = id ?? [...data.earned].reverse().find((e) => BADGES.some((b) => b.id === e)) ?? null;
		allOpen = true;
	};
	const sel = $derived(picked ? (badgeById(picked) ?? null) : null);
	const selState = $derived(
		!sel ? 'locked' : data.earned.includes(sel.id) ? 'earned' : sel.hidden ? 'hidden' : 'locked'
	);
	const selGoal = $derived(sel ? (data.close.find((g) => g.id === sel.id) ?? null) : null);

	// What is new since they last looked is marked here, in its own place, for this visit (the
	// celebration card never floats over this page: `momentPlace`).
	const news = untrack(() => (data.quiet ? { level: null, badges: [] } : data.moment));
	onMount(() => {
		if (!news.level && !news.badges.length) return;
		const t = setTimeout(() => void momentSeen(), SEEN_MS);
		return () => clearTimeout(t);
	});

	// Reading the thanks list is what marks them seen (there is no card laid over a page).
	onMount(() => {
		if (!data.thanks?.some((t) => !t.seenAt)) return;
		void fetch('/my/thanks/seen', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: '{}'
		}).catch(() => {});
	});

	// Celebrations: the person's own switch. The store already knows (the moment's own link flips it).
	const celebrating = $derived(!(xpRailStore.rail?.quiet ?? data.quiet));
	let celBusy = $state(false);
	async function setCel(on: boolean) {
		if (celBusy) return;
		celBusy = true;
		await setCelebrations(on);
		celBusy = false;
	}

	// Your year: the full dashboard only once it has a pattern (three months with a served Sunday).
	const servedMonths = $derived(
		new Set(
			(data.year?.days ?? []).filter((d) => d.state === 'served').map((d) => d.date.slice(0, 7))
		).size
	);
	const monthName = (iso: string) =>
		new Date(`${iso.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'long',
			timeZone: 'UTC'
		});
	const yearLine = $derived.by(() => {
		const y = data.year;
		if (!y) return '';
		if (!y.served && !y.ahead) return 'No Sundays on the rota yet this year.';
		if (!y.served) {
			const next = y.days.find((d) => d.state === 'ahead');
			return `No Sundays served yet this year. You have ${y.ahead} in ${monthName(next?.date ?? data.today)}.`;
		}
		return `${plural(y.served, 'Sunday')} served so far this year${y.ahead ? `, ${y.ahead} ahead` : ''}.`;
	});

	// XP by month: a chart only once two months have XP, else one line in the sources card.
	const xpMonths = $derived(data.history.filter((h) => h.gained > 0).length);
	const thisMonthXp = $derived(data.history.at(-1)?.gained ?? 0);
</script>

<Seo title="Academy progress" noindex />

<div class="page-wrap page-col">
	<AcademyHeader current="/my/learn/progress" />

	<div class="dash">
		<div class="s-12"><KpiStrip items={figures} label="Your numbers so far" /></div>

		<div class="s-4 m-12 dash-col">
			<Card tour="level-card" title="Your level" pad="md" tone="sky">
				<LevelCard
					name={data.name}
					level={data.level}
					accent={data.reward.accent}
					frame={data.reward.frame}
				/>
				<LevelsFold level={lv.level} />
			</Card>
		</div>

		<div class="s-5 m-12 dash-col">
			<Card title="Close to earning" pad="md">
				{#if data.close.length}
					<CloseToEarning goals={data.close.slice(0, 3)} bare />
				{:else}
					<QuietText>Badges you have started on show up here, nearest first.</QuietText>
				{/if}
			</Card>
		</div>

		<div class="s-3 m-12 dash-col">
			<Card tour="next-quests" title="Next up" pad="md">
				<QuestList quests={data.quests} compact />
			</Card>
		</div>

		{#if data.done?.rows.length}
			<div class="s-12" id="done">
				<Card
					tour="whats-done"
					title="What you have done"
					pad="md"
					figure="{data.done.overall.percent}% of everything"
				>
					<WhatsDone rows={data.done.rows} next={data.done.next} />
				</Card>
			</div>
		{/if}

		<div class="{data.learning?.hasCourses ? 's-5' : 's-12'} m-12 dash-col">
			<Card tour="badges" title="Badges" pad="md" figure="{earnedCount} of {BADGES.length}">
				{#snippet action()}
					<Button
						variant="quiet"
						size="sm"
						aria-label="See all {BADGES.length} badges"
						onclick={() => openAll()}
					>
						See all
					</Button>
				{/snippet}
				{#if earnedCount}
					<BadgeRow earned={data.earned} fresh={news.badges} onpick={openAll} />
				{:else}
					<QuietText>Your first badge comes with your first ticked step.</QuietText>
				{/if}
			</Card>
		</div>
		{#if data.learning?.hasCourses}
			<div class="s-7 m-12 dash-col">
				<Milestones items={data.learning.milestones} show={3} />
			</div>
		{/if}

		{#if data.learning?.hasCourses}
			<div class="s-5 m-12 dash-col" id="learning">
				<LearningRhythm
					weeks={data.learning.rhythm.weeks}
					words={data.learning.rhythm.words}
					teamMonth={data.learning.teamMonth}
				/>
			</div>
		{/if}

		{#if data.year}
			<div
				class="{data.learning?.hasCourses && servedMonths < 3 ? 's-7' : 's-12'} m-12 dash-col"
				id="year"
			>
				{#if servedMonths >= 3}
					<YourYear year={data.year} today={data.today} open />
				{:else}
					<Card title="Your year" pad="md" figure={data.year.year}>
						<QuietText>{yearLine}</QuietText>
					</Card>
				{/if}
			</div>
		{/if}

		{#if data.thanks?.length}
			<div class="s-12" id="thanks">
				<Card title="Thanks from your leaders" sem="helped" pad="md" figure={data.thanks.length}>
					<ThanksList thanks={data.thanks} />
				</Card>
			</div>
		{/if}

		<div class="s-12">
			<Card title="Your XP" pad="md" figure="{data.total} XP">
				{#if xpMonths >= 2}
					<!-- By month beside where it came from: one card, two readings of the same XP. -->
					<div class="dash">
						<div class="s-5 m-12">
							<BarChart
								data={chart}
								caption="XP gained each month over the last six months"
								unit={['XP', 'XP']}
								color={colour}
								solid
								height={120}
							/>
						</div>
						<div class="s-7 m-12">
							<Fold label="See where it came from">
								<XpSources totals={data.totals} />
							</Fold>
						</div>
					</div>
				{:else}
					<QuietText>
						{thisMonthXp ? `${thisMonthXp} XP so far this month.` : 'No XP gained this month yet.'}
					</QuietText>
					<Fold label="See where it came from">
						<XpSources totals={data.totals} />
					</Fold>
				{/if}
			</Card>
		</div>

		<!-- Last, the two things that are settings, not numbers: one row opens them in a sheet. -->
		<div class="s-12" data-tour="rewards">
			<Card pad="flush">
				<ul class="ui-list">
					<ListRow
						title="Your look and celebrations"
						meta="Ring, accent colour and the level and badge cards"
						onclick={() => (lookOpen = true)}
					/>
				</ul>
			</Card>
		</div>
	</div>

	<Sheet bind:open={lookOpen} title="Your look and celebrations">
		<div>
			<RewardsPicker
				name={data.name}
				level={lv.level}
				accent={data.reward.accent}
				frame={data.reward.frame}
				message={form?.message ?? ''}
			/>
		</div>
		<div data-tour="celebrations">
			<SettingRow
				label="Celebrations"
				hint="A small card when you reach a level or earn a badge. Turning it off never takes XP or a badge away."
				inline
			>
				<form
					method="POST"
					action="?/celebrations"
					use:enhance={({ cancel }) => {
						cancel();
						void setCel(!celebrating);
					}}
				>
					<Switch checked={celebrating} label="Celebrations" disabled={celBusy} />
				</form>
			</SettingRow>
		</div>
	</Sheet>

	<Sheet bind:open={allOpen} title="All {BADGES.length} badges">
		{#if allOpen}
			<BadgeShelf earned={data.earned} bind:picked />
		{/if}
		{#snippet footer()}
			<BadgeDetail badge={sel} state={selState} goal={selGoal} />
		{/snippet}
	</Sheet>
</div>
