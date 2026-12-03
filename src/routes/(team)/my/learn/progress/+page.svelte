<script lang="ts">
	// Progress: your level, what is close, the badges you hold (the full set in a sheet), your year
	// as a sentence until there is a pattern to draw, then XP and what your level unlocks. Your own
	// numbers only; there is no one to compare with here. docs/DESIGN.md "Game layer".
	import { enhance } from '$app/forms';
	import { plural } from '#lib/format.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import BadgeEmblem from '#lib/components/game/BadgeEmblem.svelte';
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
	import Seo from '#lib/components/Seo.svelte';
	import WhatsDone from '#lib/components/academy/WhatsDone.svelte';
	import { BarChart, Button, Card, SettingRow, Sheet } from '#lib/components/ui/index.js';
	import { BADGES, TIERS, badgeById } from '#lib/badges.js';
	import { setCelebrations, xpRailStore } from '#lib/xp-rail.svelte.js';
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

	// Badges: the earned ones sit on the page; the whole set opens in a sheet.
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
	<AcademyHeader current="/my/learn/progress" lede="Your own numbers. Only you see them." />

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

		<div class="s-12">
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
					<BadgeRow earned={data.earned} onpick={openAll} />
				{:else}
					<QuietText>Your first badge comes with your first ticked step.</QuietText>
				{/if}
			</Card>
		</div>

		{#if data.year}
			<div class="s-12" id="year">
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

		{#if xpMonths >= 2}
			<div class="s-6 m-12 dash-col">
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
		{/if}

		<div class="s-6 m-12 dash-col">
			<Card title="Your XP" pad="md" figure="{data.total} XP">
				{#if xpMonths < 2}
					<QuietText>
						{thisMonthXp ? `${thisMonthXp} XP so far this month.` : 'No XP gained this month yet.'}
					</QuietText>
				{/if}
				<Fold label="See where it came from">
					<XpSources totals={data.totals} />
				</Fold>
			</Card>
		</div>

		<div class="{xpMonths >= 2 ? 's-12' : 's-6'} m-12 dash-col">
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

		<div class="s-12">
			<Card pad="md" tour="celebrations">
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
						<button
							type="submit"
							class="sw"
							role="switch"
							aria-checked={celebrating}
							aria-label="Celebrations"
							name="on"
							value={celebrating ? 'no' : 'yes'}
							disabled={celBusy}
						>
							<span class="track" aria-hidden="true"><span class="knob"></span></span>
							<span class="word" aria-hidden="true">{celebrating ? 'On' : 'Off'}</span>
						</button>
					</form>
				</SettingRow>
			</Card>
		</div>
	</div>

	<Sheet bind:open={allOpen} title="All {BADGES.length} badges">
		{#if allOpen}
			<BadgeShelf earned={data.earned} bind:picked />
		{/if}
		{#snippet footer()}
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
		{/snippet}
	</Sheet>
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
	/* The Celebrations switch: a real button (works as a form post without script). */
	.sw {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.sw:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.sw:disabled {
		cursor: progress;
	}
	.track {
		display: flex;
		align-items: center;
		width: calc(var(--s-6) * 2);
		height: var(--s-6);
		padding: var(--s-h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.knob {
		width: calc(var(--s-6) - var(--s-1));
		height: calc(var(--s-6) - var(--s-1));
		border-radius: 50%;
		background: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	[aria-checked='true'] .track {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	[aria-checked='true'] .knob {
		transform: translateX(var(--s-6));
		background: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.track,
		.knob {
			transition: none;
		}
	}
</style>
