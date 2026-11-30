<script lang="ts">
	// "Your year" on My Sundays: your own Sundays served by month, split by the job you did in the
	// job's colour, the ones still ahead hatched, a key with the numbers, and the year as a strip
	// of service days. A gentle pace line against your own "max per month". Never red, never
	// anyone else's numbers. The chart is the BarChart (its hidden table is the text version).
	// On My Sundays the two numbers and the pace line show; the chart and the strip are one tap
	// away under "By month" (they are not on the Academy's Progress page, so they stay here).
	import { Button, Card, BarChart, YearStrip } from '#lib/components/ui/index.js';
	import LevelMark from '../game/LevelMark.svelte';
	import { appear } from '#lib/motion.js';
	import { JOB_WORDS, monthWords, yearByMonth } from '#lib/chart-data.js';
	import type { MyYearCard } from '#lib/server/my-dashboard.js';

	// `open`: the chart and the strip show at once (the Progress page); on My Sundays they are one
	// tap away.
	// `level`: your level as the card's last row (a link to Progress), so it is not a sliver card of its own.
	let {
		year,
		today,
		open = false,
		level = null
	}: {
		year: MyYearCard;
		today: string;
		open?: boolean;
		level?: { level: number; title: string; xp: number } | null;
	} = $props();
	// "Sundays" while every day counted is a Sunday; a Christmas Eve service makes it "services".
	const allSundays = $derived(
		year.days.every(
			(d) =>
				(d.state !== 'served' && d.state !== 'ahead') ||
				new Date(`${d.date.slice(0, 10)}T12:00:00Z`).getUTCDay() === 0
		)
	);
	const sundays = (n: number) =>
		allSundays ? (n === 1 ? 'Sunday' : 'Sundays') : n === 1 ? 'service' : 'services';
	const uid = $props.id();
	// svelte-ignore state_referenced_locally
	let more = $state(open);
	const chart = $derived(yearByMonth(year.days, year.year));
	const thisMonth = $derived(chart.months.findIndex((m) => m.month === today.slice(0, 7)));
	const bars = $derived(
		chart.months.map((m) => ({
			// One letter on the axis (twelve three-letter names do not fit a phone); the month is in
			// full in the bar's label and the table.
			label: m.short.slice(0, 1),
			value: 0,
			long: monthWords(m),
			parts: [
				...m.served.map((s) => ({
					name: JOB_WORDS[s.job],
					value: s.count,
					color: `var(--${s.job}solid)`
				})),
				...(m.ahead
					? [{ name: 'Still ahead', value: m.ahead, color: 'var(--ink3)', hatch: true }]
					: [])
			]
		}))
	);
</script>

<Card sem="year" title="Your year" figure={String(year.year)}>
	<div class="yy">
		<dl class="nums">
			<div>
				<dt>Served so far</dt>
				<dd><strong>{year.served}</strong> {sundays(year.served)}</dd>
			</div>
			<div>
				<dt>Still ahead in {year.year}</dt>
				<dd><strong>{year.ahead}</strong> {sundays(year.ahead)}</dd>
			</div>
		</dl>
		{#if year.pace}
			<div class="pace">
				<p>{year.pace.text}</p>
				{#if year.pace.over}
					<Button variant="secondary" href="/my/details#away">Tell us days you'll be away</Button>
				{/if}
			</div>
		{/if}
		{#if year.days.length}
			<div>
				<Button
					variant="quiet"
					size="sm"
					aria-expanded={more}
					aria-controls="yy-{uid}"
					onclick={() => (more = !more)}
				>
					{more ? 'Hide the months' : 'See it by month'}
				</Button>
			</div>
		{:else}
			<p class="sub">No Sundays on the rota for {year.year} yet.</p>
		{/if}
		{#if more}
			<div class="yy" id="yy-{uid}" in:appear>
				{#if year.served + year.ahead > 0}
					<BarChart
						data={bars}
						caption="Your Sundays by month in {year.year}, by job"
						unit={['Sunday', 'Sundays']}
						height={130}
						current={thisMonth}
						solid
					/>
					<ul class="key" aria-label="Key: your Sundays by job">
						{#each chart.jobs as j (j.job)}
							<li>
								<span class="sw" style:background="var(--{j.job}solid)" aria-hidden="true"></span>
								{JOB_WORDS[j.job]}, {j.count}
							</li>
						{/each}
						{#if chart.aheadTotal}
							<li>
								<span class="sw ahead" aria-hidden="true"></span>Still ahead, {chart.aheadTotal}
							</li>
						{/if}
					</ul>
				{/if}
				<YearStrip days={year.days} {today} label="Your service days in {year.year}" />
			</div>
		{/if}
		{#if level}
			<a class="lvl" href="/my/learn/progress">
				<LevelMark level={level.level} size={28} />
				<span>
					<strong>Level {level.level}, {level.title}</strong>
					<small>{level.xp} XP. See your progress</small>
				</span>
			</a>
		{/if}
	</div>
</Card>

<style>
	.yy {
		display: grid;
		gap: var(--s-4);
	}
	.nums {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-8);
		margin: 0;
	}
	.nums dt {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.nums dd {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
	}
	.nums strong {
		color: var(--ink);
		font-size: var(--t-2xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.key {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 24px;
	}
	.sw {
		width: 14px;
		height: 14px;
		border-radius: 3px;
	}
	.sw.ahead {
		background: repeating-linear-gradient(135deg, var(--ink3) 0 2px, transparent 2px 5px);
		box-shadow: inset 0 0 0 1px var(--ink3);
	}
	.pace {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		padding-block-start: var(--s-3);
		border-block-start: 1px solid var(--ln);
	}
	.lvl {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding-block-start: var(--s-3);
		border-block-start: 1px solid var(--ln);
		color: var(--ink);
		text-decoration: none;
	}
	.lvl span {
		display: flex;
		flex-direction: column;
		line-height: 1.25;
	}
	.lvl small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lvl:hover strong {
		text-decoration: underline;
	}
	.lvl:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pace p,
	.sub {
		margin: 0;
		color: var(--ink2);
		max-inline-size: 60ch;
	}
</style>
