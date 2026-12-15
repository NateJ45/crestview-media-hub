<script lang="ts">
	// Insights (docs/REFERENCE.md "Insights", DESIGN.md "Insights"): two halves on one dashboard.
	// "You" is the person's own numbers; "The team" is counts only, never a name. Every chart has
	// a number and a word beside its colour and a table as its text version (BarChart,
	// ProgressBar, Ring). Never red, no ranking, no streak, nothing that counts down.
	import { serviceName } from '#lib/catalog.js';
	import {
		BarChart,
		Card,
		KpiStrip,
		PageHeader,
		ProgressBar,
		Ring
	} from '#lib/components/ui/index.js';
	import { JOB_WORDS, monthWords, yearByMonth, coverageWords } from '#lib/chart-data.js';
	import { sundaysWord } from '#lib/insights.js';
	import type { Insights } from '#lib/server/insights.js';

	let { data }: { data: Insights } = $props();

	const you = $derived(data.you);
	const team = $derived(data.team);
	const day = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'long',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	const short = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'short',
			timeZone: 'UTC'
		});
	const year = $derived(team.year.year);

	// You: Sundays by month, split by job (the same chart as "Your year").
	const chart = $derived(you ? yearByMonth(you.year.days, you.year.year) : null);
	const thisMonth = $derived(
		chart ? chart.months.findIndex((m) => m.month === data.today.slice(0, 7)) : -1
	);
	const bars = $derived(
		(chart?.months ?? []).map((m) => ({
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
	const jobMax = $derived(Math.max(1, ...(chart?.jobs ?? []).map((j) => j.count)));
	const serviceMax = $derived(Math.max(1, ...(you?.services ?? []).map((s) => s.count)));

	const youKpis = $derived(
		you
			? [
					{ label: 'Served this year', value: you.year.served, sem: 'schedule', hint: 'Sundays' },
					{ label: 'On the rota ahead', value: you.year.ahead, sem: 'calendar', hint: 'Sundays' },
					{
						label: '"I\'ll be there" ahead',
						value: you.ahead.of ? `${you.ahead.said} of ${you.ahead.of}` : 0,
						pending: !you.ahead.of,
						sem: 'confirm',
						hint: you.ahead.of
							? 'Sundays you said so before the day'
							: 'Starts with your first Sunday'
					},
					{
						label: 'Courses passed',
						value: you.learning.courses,
						sem: 'courses',
						href: '/my/learn/library?kind=course',
						pending: !you.learning.courses,
						hint: you.learning.courses ? undefined : 'None yet'
					}
				]
			: []
	);

	// The team: counts only.
	const teamKpis = $derived([
		{ label: 'On the team', value: team.size, sem: 'people', hint: 'People on the rota' },
		// Left out while the rota starts this year (everyone would count as new).
		...(team.year.newThisYear === null
			? []
			: [
					{
						label: 'New this year',
						value: team.year.newThisYear,
						sem: 'enquiries',
						hint: 'First Sunday in ' + year
					}
				]),
		{
			label: 'Sundays this year',
			value: team.year.sundays,
			sem: 'schedule',
			hint: `${team.year.fullyCovered} with every job filled`
		},
		{
			label: 'Jobs done together',
			value: team.year.jobsDone,
			sem: 'insights',
			hint: `By ${team.year.served} people`
		}
	]);
	const coverBars = $derived(
		team.coverage.map((c) => ({
			label: c.date.slice(8, 10).replace(/^0/, ''),
			sub: short(c.date),
			value: c.filled,
			over: c.open,
			text: `${c.filled}/${c.needed}`,
			long: `${day(c.date)}: ${coverageWords(c)}`
		}))
	);
	const trainMax = $derived(Math.max(1, ...team.trained.map((t) => t.trained + t.learning)));
	const together = $derived(
		[
			{ label: 'Shoots done', value: team.shootsDone, one: 'shoot done', many: 'shoots done' },
			{ label: 'Faults fixed', value: team.faultsFixed, one: 'fault fixed', many: 'faults fixed' },
			{
				label: 'Courses passed',
				value: team.coursesPassed,
				one: 'course passed',
				many: 'courses passed'
			},
			{
				label: 'Guides in the library',
				value: team.guidesPublished,
				one: 'guide in the library',
				many: 'guides in the library'
			}
		].filter((t) => t.value > 0)
	);
	const togetherLine = $derived(
		`Together in ${year}: ${team.year.jobsDone} ${team.year.jobsDone === 1 ? 'job' : 'jobs'} on ${sundaysWord(team.year.sundays)}` +
			(together.length
				? `, ${together.map((t) => `${t.value} ${t.value === 1 ? t.one : t.many}`).join(', ')}`
				: '') +
			'.'
	);
</script>

<div class="page-wrap">
	<PageHeader title="Insights" />

	{#if you}
		<h2 class="band" id="you">You</h2>
		<div class="dash">
			<KpiStrip label="Your numbers for {you.year.year}" items={youKpis} />

			<Card
				class="s-8 m-12"
				sem="year"
				title="Your Sundays by month"
				figure={String(you.year.year)}
			>
				{#if you.year.served + you.year.ahead > 0}
					<BarChart
						data={bars}
						caption="Your Sundays by month in {you.year.year}, by job"
						unit={['Sunday', 'Sundays']}
						height={150}
						current={thisMonth}
						solid
					/>
					<ul class="key" aria-label="Key: your Sundays by job">
						{#each chart?.jobs ?? [] as j (j.job)}
							<li>
								<span class="sw" style:background="var(--{j.job}solid)" aria-hidden="true"></span>
								{JOB_WORDS[j.job]}, {j.count}
							</li>
						{/each}
						{#if chart?.aheadTotal}
							<li>
								<span class="sw ahead" aria-hidden="true"></span>Still ahead, {chart.aheadTotal}
							</li>
						{/if}
					</ul>
				{:else}
					<p class="quiet">
						No Sundays on the rota for {you.year.year} yet. Your first one starts the chart.
					</p>
				{/if}
			</Card>

			<Card class="s-4 m-6" sem="roster" title="Jobs and services">
				{#if chart?.jobs.length || you.services.length}
					<div class="rows">
						<h3 class="mini">Jobs</h3>
						{#each chart?.jobs ?? [] as j (j.job)}
							<ProgressBar
								label={JOB_WORDS[j.job]}
								value={j.count}
								max={jobMax}
								tone={j.job}
								count={sundaysWord(j.count)}
							/>
						{/each}
						<h3 class="mini">Services</h3>
						{#each you.services as s (s.name)}
							<ProgressBar
								label={serviceName(s.name)}
								value={s.count}
								max={serviceMax}
								count={sundaysWord(s.count)}
							/>
						{/each}
					</div>
				{:else}
					<p class="quiet">Once you have served, your jobs and services show here.</p>
				{/if}
			</Card>

			<Card
				class="s-4 m-6"
				sem="paths"
				title="Your training"
				link={{ href: '/my/learn/paths', label: 'My jobs' }}
			>
				{#if you.paths.length}
					<div class="rows">
						{#each you.paths as p (p.job)}
							{@const trained = p.level === 'Trained'}
							<!-- Trained is trained: the path's steps are help, never a gap to close. -->
							<ProgressBar
								label={p.label}
								value={trained ? p.total : p.done}
								max={p.total}
								tone={p.tone as 'sound'}
								zero={p.level ? `${p.level}, path not begun` : 'Path not begun'}
								count={trained
									? 'Trained'
									: `${p.done} of ${p.total} steps${p.level ? `, ${p.level}` : ''}`}
							/>
						{/each}
					</div>
				{:else}
					<p class="quiet">Pick a job in the Academy and its steps show here.</p>
				{/if}
			</Card>

			<Card class="s-4 m-6" sem="learning" title="Reading and courses">
				<dl class="facts">
					<div>
						<dt>Guides read</dt>
						<dd class="readout">{you.learning.guides}</dd>
					</div>
					<div>
						<dt>Lessons read</dt>
						<dd class="readout">{you.learning.lessons}</dd>
					</div>
					<div>
						<dt>Courses passed</dt>
						<dd class="readout">{you.learning.courses}</dd>
					</div>
				</dl>
			</Card>

			<Card class="s-4 m-6" sem="progress" title="Milestones">
				{#if you.milestones.first}
					<div class="ms">
						<Ring
							value={Math.min(you.milestones.total, 100)}
							max={100}
							label="Sundays served, towards 100"
							unit="Sundays"
							size={88}
							color="var(--sky)"
						/>
						<ul class="ms-list">
							<li>
								<strong>{sundaysWord(you.milestones.total)}</strong> served in all.
								{#if you.milestones.hundredth}Your 100th was on {day(
										you.milestones.hundredth
									)}.{/if}
							</li>
							<li>Your first Sunday was {day(you.milestones.first)}.</li>
							{#if you.milestones.nextAnniversary}
								<li>
									{you.milestones.years
										? `${you.milestones.years} ${you.milestones.years === 1 ? 'year' : 'years'} on the team. `
										: ''}Your
									{you.milestones.years ? 'next' : 'first'} team anniversary is {day(
										you.milestones.nextAnniversary
									)}.
								</li>
							{/if}
						</ul>
					</div>
				{:else}
					<p class="quiet">Your first Sunday starts your milestones.</p>
				{/if}
			</Card>

			{#if you.beside.length}
				<Card class="s-4 m-6" sem="people" title="Often beside you">
					<p class="quiet">People you served alongside this year.</p>
					<ul class="names">
						{#each you.beside as name (name)}<li>{name}</li>{/each}
					</ul>
				</Card>
			{/if}
		</div>
	{/if}

	<h2 class="band" id="team">The team</h2>
	<p class="quiet">Counts for the whole team in {year}. Nobody is named here.</p>
	<div class="dash">
		<KpiStrip label="The team in {year}" items={teamKpis} />

		<Card class="s-7 m-12" sem="coverage" title="The next eight weeks">
			{#if coverBars.length}
				<BarChart
					data={coverBars}
					caption="Jobs filled and still open on each service day in the next eight weeks"
					unit={['job filled', 'jobs filled']}
					overUnit={['job open', 'jobs open']}
					height={150}
					current={0}
				/>
				<ul class="key" aria-label="Key: the next eight weeks">
					<li><span class="sw" style:background="var(--sky)" aria-hidden="true"></span>Filled</li>
					<li><span class="sw open" aria-hidden="true"></span>Still open</li>
				</ul>
			{:else}
				<p class="quiet">No service days on the rota in the next eight weeks yet.</p>
			{/if}
		</Card>

		<Card class="s-5 m-12" sem="training" title="Trained per job">
			{#if team.trained.length}
				<div class="rows">
					{#each team.trained as t (t.job)}
						<ProgressBar
							label={t.job}
							value={t.trained}
							max={trainMax}
							tone={t.tone as 'sound'}
							count="{t.trained} trained{t.learning ? `, ${t.learning} learning` : ''}"
						/>
					{/each}
				</div>
			{:else}
				<p class="quiet">Training numbers show once the Training list has people on it.</p>
			{/if}
		</Card>

		<Card class="s-12" sem="insights" title="This year together" figure={String(year)}>
			<p class="together">{togetherLine}</p>
			{#if together.length}
				<dl class="facts wide">
					{#each together as t (t.label)}
						<div>
							<dt>{t.label}</dt>
							<dd class="readout">{t.value}</dd>
						</div>
					{/each}
				</dl>
			{/if}
		</Card>
	</div>
</div>

<style>
	.band {
		margin: var(--s-6) 0 var(--s-3);
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.band + .quiet {
		margin-block: calc(var(--s-2) * -1) var(--s-3);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		max-inline-size: 60ch;
	}
	.rows {
		display: grid;
		gap: var(--s-3);
	}
	.mini {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.key {
		list-style: none;
		margin: var(--s-3) 0 0;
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
	}
	.sw {
		width: 14px; /* raw-ok: legend swatch, same as YourYear */
		height: 14px; /* raw-ok: legend swatch */
		border-radius: var(--r-hair);
	}
	.sw.ahead {
		background: repeating-linear-gradient(135deg, var(--ink3) 0 2px, transparent 2px 5px);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ink3);
	}
	.sw.open {
		background: repeating-linear-gradient(135deg, var(--warn) 0 2px, transparent 2px 5px);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--warn);
	}
	.facts {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-3);
	}
	.facts.wide {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
	}
	.facts div {
		display: flex;
		flex-direction: column-reverse;
		gap: var(--s-1);
	}
	.facts dt {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.facts dd {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
	}
	.ms {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.ms-list,
	.names {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.names {
		margin-block-start: var(--s-3);
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		color: var(--ink);
	}
	.names li {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf2);
	}
	.together {
		margin: 0 0 var(--s-4);
		max-inline-size: 70ch;
	}
</style>
