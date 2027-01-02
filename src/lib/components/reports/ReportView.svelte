<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	import { SCHEDULE_DESK } from '#lib/schedule-link.js';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { dashBuild } from '#lib/dash-build.js';
	// Report template (docs/DESIGN.md "Report"): five headline numbers each with the change
	// since the period start, one chart per question with a sentence under the title, a period
	// switch, a plain data table, and a one-page print version for church leadership.
	// Counts only: the stored stats hold no names. Collection starts the day this shipped,
	// so with fewer than two days there is no trend, just today's numbers and a calm line.
	import {
		AreaChart,
		BarChart,
		Button,
		Card,
		DataTable,
		KpiStrip,
		Toolbar,
		ViewMenu,
		Table,
		type Column
	} from '#lib/components/ui/index.js';
	import {
		PERIODS,
		baseline,
		confirmationsBySunday,
		countingSince,
		dayWords,
		dayWordsYear,
		headlines,
		inPeriod,
		periodStart,
		reportSentences,
		thin,
		type PeriodDays
	} from '#lib/report.js';
	import { orderUse } from '#lib/order-use.js';
	import { reportTiles } from '#lib/report-tiles.js';
	import { helpfulSummary } from '#lib/wiki/helpful.js';
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import ShowMenu from './ShowMenu.svelte';
	import Facts from '#lib/components/admin/Facts.svelte';
	import ReachCard from '#lib/components/pwa/ReachCard.svelte';
	import { dateParts, fmtDay } from '../../../routes/(admin)/admin/format.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { ReportPart } from './types.js';

	let { data }: { data: ReportPart } = $props();
	// Builds in on the first visit this session (DESIGN.md "Dashboards build in").
	dashBuild();

	// The three views are URL-driven (?view=trends|cover|numbers|hub), like the Training views.
	const VIEWS = ['trends', 'cover', 'numbers', 'hub'] as const;
	const view = $derived(VIEWS.find((v) => v === page.url.searchParams.get('view')) ?? 'trends');
	let viewValue = $state('trends');
	$effect(() => {
		viewValue = view;
	});
	const goView = (v: string) =>
		goto(v === 'trends' ? page.url.pathname : `?view=${v}`, { reset: false });

	let days = $state<PeriodDays>(90);
	const period = $derived(PERIODS.find((p) => p.days === days)!);
	const inP = $derived(inPeriod(data.rows, data.today, days));
	const base = $derived(baseline(data.rows, data.today, days));
	const heads = $derived(headlines(data.current, base));
	const hasTrend = $derived(inP.length >= 2);
	const since = $derived(countingSince(data.rows) ?? data.today);
	const sentences = $derived(reportSentences(data.current));
	const first = $derived(inP[0]);
	// The stats header: up to three tiles per view, each with its change on the period before.
	const tiles = $derived(
		reportTiles({
			view,
			days,
			today: data.today,
			current: data.current,
			rows: data.rows,
			since,
			...data.periods,
			usage: data.usage,
			helpful: data.helpful,
			guides: data.guides
		})
	);

	const tone = {
		sound: 'var(--soundsolid)',
		pp: 'var(--ppsolid)',
		stream: 'var(--streamsolid)',
		cam: 'var(--camsolid)'
	};
	const JOBS = $derived([
		{ key: 'sound', name: jobName('sound') },
		{ key: 'pp', name: jobName('pro') },
		{ key: 'stream', name: jobName('stream') },
		{ key: 'cam', name: jobName('camera') }
	] as const);

	const niceMax = (v: number) => Math.max(4, Math.ceil(v / 4) * 4);

	// Points for the time charts: at most 12 days spread across the period.
	const pts = $derived(thin(inP, 12));
	const point = (day: string, value: number) => {
		const p = dateParts(day);
		return { label: p.day, sub: p.month, long: fmtDay(day), value };
	};
	const fillPts = $derived(pts.map((r) => point(r.day, r.weeks8.rate ?? 0)));
	const rotaPts = $derived(pts.map((r) => point(r.day, r.people.onRota)));
	const trainedPts = $derived(pts.map((r) => point(r.day, r.people.trainedAny)));
	const peopleMax = $derived(
		niceMax(Math.max(...pts.map((r) => r.people.onRota), ...pts.map((r) => r.people.trainedAny)))
	);

	const jobBars = $derived(
		JOBS.map((j) => ({
			// "ProPresenter" does not fit four across at 320px; the table text says the full name.
			label: j.name === 'ProPresenter' ? 'Pro' : j.name,
			long: j.name,
			value: 0,
			color: tone[j.key],
			parts: [
				{ name: 'Trained', value: data.current.people.trained[j.key], color: tone[j.key] },
				{
					name: 'Learning',
					value: data.current.people.learning[j.key],
					color: tone[j.key],
					hatch: true
				}
			]
		}))
	);

	const sundays = $derived(confirmationsBySunday(inP));
	const sundayBars = $derived(
		sundays.map((s) => {
			const p = dateParts(s.date);
			return {
				label: p.day,
				sub: p.month,
				long: fmtDay(s.date),
				value: 0,
				parts: [
					{ name: 'Confirmed', value: s.confirmed, color: 'var(--ok)' },
					{ name: 'Not yet', value: s.notYet, color: 'var(--sky)', hatch: true },
					{ name: "Can't make it", value: s.cant, color: 'var(--bad)' }
				]
			};
		})
	);

	const monthCount = $derived(days <= 30 ? 2 : days <= 90 ? 4 : 12);
	const months = $derived(data.months.slice(-monthCount));
	const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
	const monthBars = (key: 'enquiries' | 'swaps') =>
		months.map((m) => ({
			label: monthLabel.format(new Date(`${m.month}-01T00:00:00Z`)),
			sub: m.month.slice(0, 4),
			long: `${monthLabel.format(new Date(`${m.month}-01T00:00:00Z`))} ${m.month.slice(0, 4)}`,
			value: m[key]
		}));

	const tableRows = $derived(thin(inP, 12));

	// The usual order (booth piece C): is it used? Counts only, no names.
	const use = $derived(orderUse(data.usage, data.today, days));
	const useBars = $derived(
		use.weekly.map((w) => {
			const p = dateParts(w.from);
			return {
				label: p.day,
				sub: p.month,
				long: `Week from ${fmtDay(w.from)}`,
				value: 0,
				parts: [
					{ name: 'Opened', value: w.views, color: 'var(--sky)' },
					{ name: 'Switched or jumped', value: w.interactions, color: 'var(--sky)', hatch: true }
				]
			};
		})
	);
	const times = (n: number) => (n === 1 ? 'once' : `${n} times`);

	// "Did this guide help?" (counts only, never who): the most helpful guides, and the ones
	// with a No so coordinators know which to improve.
	const helped = $derived(helpfulSummary(data.helpful, data.guides, data.today, days));
	const answers = $derived(helped.yes + helped.no);
	// Both quiet cards empty: they share one row as one-line cards (DESIGN.md "Dashboard grid").
	const quiet = $derived(answers === 0 && data.misses.length === 0);
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const rateWords = (v: number | null) => (v === null ? 'none' : `${v}%`);
	const thenNow = (a: number, b: number) => `${a} then, ${b} now`;
	const range = $derived(
		`${dayWords(since > periodStart(data.today, days) ? since : periodStart(data.today, days))} to ${dayWordsYear(data.today)}`
	);

	// The numbers table: one line a day, scrolling sideways inside its own box on a phone.
	const dayHeads = [
		'Jobs filled',
		'Open slots',
		'On the schedule',
		'Trained',
		'Signed in (30 days)',
		'Confirmed',
		'Not yet',
		"Can't make it"
	];
	const coverItems = $derived([
		{ label: 'Said no', value: data.cover.saidNo },
		{ label: 'No answer in time', value: data.cover.noAnswer },
		{
			label: 'Typical time to fill',
			value:
				data.cover.medianHours === null
					? 'None yet'
					: data.cover.medianHours < 1
						? 'Under an hour'
						: `${data.cover.medianHours} hours`
		}
	]);
	type GuideRow = { id: string; slug?: string; title: string; yes: number; no: number };
	const improveCols: Column<GuideRow>[] = [
		{ key: 'title', label: 'Guide' },
		{
			key: 'answers',
			label: 'Answers',
			value: (g) =>
				`${plural(g.no, 'No', 'No answers')}${g.yes ? `, ${plural(g.yes, 'Yes', 'Yes')}` : ''}`
		}
	];
	const helpfulCols: Column<GuideRow>[] = [
		{ key: 'title', label: 'Guide' },
		{ key: 'answers', label: 'Answers', value: (g) => plural(g.yes, 'Yes', 'Yes') }
	];
	type Miss = { words: string; n: number };
	const missCols: Column<Miss>[] = [
		{ key: 'words', label: 'What they typed' },
		{ key: 'times', label: 'How often', value: (m) => plural(m.n, 'time', 'times') }
	];
	const periodOptions = PERIODS.map((p) => ({ value: String(p.days), label: p.label }));
	let periodValue = $state('90');
	$effect(() => {
		days = Number(periodValue) as PeriodDays;
	});
</script>

<div class="screen-only">
	<AdminHeader
		title={data.shows.length > 1 ? 'Reports' : 'Report'}
		status={base
			? `Compared with ${dayWords(base.day)}.`
			: `Counting since ${dayWordsYear(since)}.`}
		phoneMenu={[
			{ label: 'Print this report', icon: 'slides', onselect: () => window.print() },
			{ label: 'Download the numbers (CSV)', icon: 'arrow-down', href: '/admin/report/csv' }
		]}
	>
		{#snippet actions()}
			<Button variant="secondary" icon="arrow-down" href="/admin/report/csv" download>
				Download CSV
			</Button>
			<Button icon="slides" onclick={() => window.print()}>Print this report</Button>
		{/snippet}
	</AdminHeader>
</div>

<div class="stack screen-only">
	<Toolbar label="Report view and period">
		{#snippet start()}
			<!-- Two menus wrap onto a second line on a narrow phone rather than scroll under the edge. -->
			<span
				style:display="flex"
				style:flex-wrap="wrap"
				style:gap="var(--s-2)"
				style:flex="1 1 100%"
				style:min-width="0"
			>
				<ShowMenu show="report" shows={data.shows} />
				<span data-tour="report-view">
					<ViewMenu
						label="View"
						options={[
							{ value: 'trends', label: 'Trends' },
							{ value: 'cover', label: 'Cover' },
							{ value: 'numbers', label: 'Numbers' },
							{ value: 'hub', label: 'Hub use' }
						]}
						value={viewValue}
						onpick={goView}
					/>
				</span>
				<span data-tour="report-period">
					<ViewMenu
						label="Period"
						options={periodOptions}
						value={periodValue}
						onpick={(v) => (periodValue = v)}
					/>
				</span>
			</span>
		{/snippet}
	</Toolbar>

	<div class="dash">
		<KpiStrip tour="team-report" label="Headline numbers, {period.words}" items={tiles} />

		{#if view === 'trends'}
			{#if !hasTrend}
				<Card tour="report-trends" class="s-12" label="Trends">
					<EmptyState title="Trends start tomorrow" icon="chart" kind="nobody">
						The hub counts once a day. From the second day, the charts draw here by themselves.
					</EmptyState>
				</Card>
			{:else}
				<Card
					tour="report-trends"
					class="s-7 m-12"
					sem="coverage"
					title="Jobs filled over time"
					link={{ href: SCHEDULE_DESK, label: 'Schedule' }}
					figure={rateWords(data.current.weeks8.rate)}
					figureTone="sky"
				>
					<p class="reading">
						The share of jobs in the next eight weeks that have someone on them:
						{rateWords(first.weeks8.rate)} on {dayWords(first.day)}, {rateWords(
							data.current.weeks8.rate
						)} now.
					</p>
					<AreaChart
						data={fillPts}
						caption="Share of the next eight weeks' jobs that have someone on them, by day"
						max={100}
						height={300}
						current={fillPts.length - 1}
						color="var(--sky)"
					/>
				</Card>

				<Card class="s-5 m-12" sem="trend" title="In words" figure="Today">
					{#each sentences as s (s)}<p class="reading">{s}</p>{/each}
				</Card>

				<Card
					class="s-12"
					sem="people"
					title="People and training"
					link={{ href: '/my/learn/team?view=levels', label: 'Training' }}
				>
					<p class="reading">
						On the schedule: {thenNow(first.people.onRota, data.current.people.onRota)}. Trained on
						a job: {thenNow(first.people.trainedAny, data.current.people.trainedAny)}. Striped means
						still learning.
					</p>
					<div class="pair">
						<div class="stackcharts">
							<h3>On the schedule</h3>
							<AreaChart
								data={rotaPts}
								caption="People on the schedule, by day"
								max={peopleMax}
								format={(v) => String(v)}
								height={110}
								current={rotaPts.length - 1}
								color="var(--sky)"
							/>
							<h3>Trained on at least one job</h3>
							<AreaChart
								data={trainedPts}
								caption="People trained on at least one job, by day"
								max={peopleMax}
								format={(v) => String(v)}
								height={110}
								current={trainedPts.length - 1}
								color="var(--ok)"
							/>
						</div>
						<div>
							<h3>Trained on each job</h3>
							<BarChart
								data={jobBars}
								caption="People trained and still learning, by job"
								unit={['person', 'people']}
								solid
								height={190}
							/>
						</div>
					</div>
				</Card>
			{/if}
		{:else if view === 'cover'}
			{#if !hasTrend}
				<Card class="s-12" label="Cover and sign-ups">
					<EmptyState title="Cover and sign-ups start tomorrow" icon="chart" kind="nobody">
						The hub counts once a day. From the second day, the charts draw here by themselves.
					</EmptyState>
				</Card>
			{:else}
				<Card class="s-12" sem="confirm" title="Who confirmed, Sunday by Sunday">
					<p class="reading">For each Sunday, the last count taken on or before that day.</p>
					{#if sundayBars.length === 0}
						<EmptyState variant="line" title="No Sunday has been counted yet." />
					{:else}
						<BarChart
							data={sundayBars}
							caption="Confirmed, not yet and can't make it, by Sunday"
							unit={['person', 'people']}
							solid
							height={190}
						/>
						<p class="key">
							<span><i class="sw" style:background="var(--ok)"></i>Confirmed</span>
							<span><i class="sw hatch" style:--c="var(--sky)"></i>Not yet</span>
							<span><i class="sw" style:background="var(--bad)"></i>Can't make it</span>
						</p>
					{/if}
				</Card>

				<Card
					class="s-5 m-12"
					sem="cover"
					title="Finding cover"
					figure="Last 90 days"
					link={{ href: '/admin', label: 'Needs you' }}
				>
					<p class="reading">
						"I can't make it" sent from the hub, and asks made from the gaps card on the overview.
						Time to fill runs from the "can't make it" (or the first ask) to the yes.
					</p>
					<Facts label="Finding cover, last 90 days" items={coverItems} />
				</Card>

				<Card
					class="s-7 m-12"
					sem="enquiries"
					title="Sign-ups and swaps each month"
					link={{ href: '/admin/enquiries', label: 'Sign-ups' }}
				>
					<p class="reading">
						Sign-ups from the form on the website, and swaps from the old Swap Log (frozen when the
						Sheet retired, its newest 50).
					</p>
					<div class="pair">
						<div>
							<h3>Sign-ups</h3>
							<BarChart
								data={monthBars('enquiries')}
								caption="Sign-ups, by month"
								unit={['sign-up', 'sign-ups']}
								solid
								height={140}
							/>
						</div>
						<div>
							<h3>Swaps</h3>
							<BarChart
								data={monthBars('swaps')}
								caption="Swap Log entries, by month"
								unit={['swap', 'swaps']}
								color="var(--warn)"
								solid
								height={140}
							/>
						</div>
					</div>
				</Card>
			{/if}
		{:else if view === 'numbers'}
			{#if !hasTrend}
				<Card class="s-12" sem="trend" title="The numbers">
					<EmptyState title="The table starts tomorrow" icon="chart" kind="nobody">
						The hub counts once a day. Each day adds a row, and the CSV has every one.
					</EmptyState>
				</Card>
			{:else}
				<Card class="s-12" sem="trend" title="The numbers" figure="Sampled days" pad="flush">
					<Table
						caption="Counts across {period.words}, a few days spread across it. The CSV has every day."
						captionHidden
					>
						<thead>
							<tr>
								<th scope="col">Day</th>
								{#each dayHeads as h (h)}<th scope="col" class="num">{h}</th>{/each}
							</tr>
						</thead>
						<tbody>
							{#each tableRows as r (r.day)}
								<tr>
									<th scope="row">{fmtDay(r.day)}</th>
									<td class="num">{rateWords(r.weeks8.rate)}</td>
									<td class="num">{r.weeks8.open}</td>
									<td class="num">{r.people.onRota}</td>
									<td class="num">{r.people.trainedAny}</td>
									<td class="num">{r.signIns.last30}</td>
									<td class="num">{r.confirmations.confirmed}</td>
									<td class="num">{r.confirmations.notYet}</td>
									<td class="num">{r.confirmations.cant}</td>
								</tr>
							{/each}
						</tbody>
					</Table>
				</Card>
			{/if}
		{:else}
			<Card
				class={quiet ? 's-12' : 's-6 m-12'}
				sem="order"
				title="The usual order"
				figure="{use.views} {use.views === 1 ? 'open' : 'opens'}"
			>
				<p class="reading">
					{#if use.views === 0}
						Nobody has opened the usual order in {period.words} yet. It counts opens and taps only, never
						who.
					{:else}
						Opened {times(use.views)} on {use.days}
						{use.days === 1 ? 'day' : 'different days'} in {period.words}, with
						{use.interactions}
						{use.interactions === 1 ? 'tap' : 'taps'} on a service, a job's cues or the running order.
						Counts only, never who.
					{/if}
				</p>
				<BarChart
					data={useBars}
					caption="Opens of the usual order and taps inside it, by week"
					unit={['time', 'times']}
					solid
					height={140}
				/>
				<p class="key" hidden={use.views === 0}>
					<span><i class="sw" style:background="var(--sky)"></i>Opened</span>
					<span><i class="sw hatch" style:--c="var(--sky)"></i>Switched or jumped</span>
				</p>
			</Card>

			<Card
				class="s-6 m-12"
				sem="helped"
				title="Did the guides help?"
				link={{ href: '/admin/wiki?kind=guides', label: 'Guides' }}
				figure={plural(answers, 'answer', 'answers')}
				pad={answers === 0 ? 'line' : 'md'}
			>
				{#if answers === 0}
					<p>No answers in {period.words} yet. Counts Yes and No taps only, never who.</p>
				{:else}
					<p class="reading">
						{plural(helped.yes, 'Yes', 'Yes answers')} and {plural(helped.no, 'No', 'No answers')} in
						{period.words}. Counts only, never who, and one tap per guide per day from each place.
					</p>
					{#if helped.improve.length}
						<DataTable
							columns={improveCols}
							rows={helped.improve}
							rowKey={(g) => g.id}
							href={(g) => `/admin/wiki/${g.id}`}
							caption="Guides to improve"
							captionHidden={false}
						/>
					{/if}
					{#if helped.helpful.length}
						<DataTable
							columns={helpfulCols}
							rows={helped.helpful}
							rowKey={(g) => g.id}
							href={(g) => `/wiki/${g.slug}`}
							caption="Most helpful"
							captionHidden={false}
						/>
					{/if}
				{/if}
			</Card>

			<Card
				class={quiet ? 's-6 m-12' : 's-12'}
				sem="searches"
				title="Searched for, not found"
				figure="Last 90 days"
				pad={data.misses.length === 0 ? 'line' : 'md'}
			>
				{#if data.misses.length === 0}
					<p>Every search found something. Only the words are kept, never who.</p>
				{:else}
					<p class="reading">
						What people typed into search that found nothing, most often first. These are the guides
						worth writing next. Only the words are kept, never who searched, and names are left out.
					</p>
					<DataTable
						columns={missCols}
						rows={data.misses}
						rowKey={(m) => m.words}
						caption="Searched for, not found"
					/>
				{/if}
			</Card>

			<ReachCard class="s-12" reach={data.reach} />
		{/if}
	</div>
</div>

<!-- The one-page print version: plain black on white, counts and sentences, no chrome. -->
<article class="print-only" aria-label="Media Team report">
	<header>
		<p class="church">Crestview Presbyterian Church</p>
		<h1>Media Team report</h1>
		<p class="range">{range} ({period.label}). Printed {dayWordsYear(data.today)}.</p>
	</header>

	<ul class="figs">
		{#each heads as h (h.key)}
			<li>
				<strong>{h.value}</strong>
				<span>{h.label}</span>
				<small>{h.change || h.hint}</small>
			</li>
		{/each}
	</ul>

	{#if sentences.length}
		<ul class="said">
			{#each sentences as s (s)}<li>{s}</li>{/each}
		</ul>
	{/if}

	<h2>Trained on each job</h2>
	<table>
		<thead>
			<tr><th>Job</th><th>Trained</th><th>Still learning</th></tr>
		</thead>
		<tbody>
			{#each JOBS as j (j.key)}
				<tr>
					<th scope="row">{j.name}</th>
					<td>{data.current.people.trained[j.key]}</td>
					<td>{data.current.people.learning[j.key]}</td>
				</tr>
			{/each}
		</tbody>
	</table>

	{#if hasTrend}
		<h2>Over {period.words}</h2>
		<table>
			<thead>
				<tr>
					<th>Day</th><th>Jobs filled</th><th>Open slots</th><th>On the schedule</th><th>
						Trained
					</th>
					<th>Signed in</th>
				</tr>
			</thead>
			<tbody>
				{#each thin(inP, 6) as r (r.day)}
					<tr>
						<th scope="row">{dayWords(r.day)}</th>
						<td>{rateWords(r.weeks8.rate)}</td>
						<td>{r.weeks8.open}</td>
						<td>{r.people.onRota}</td>
						<td>{r.people.trainedAny}</td>
						<td>{r.signIns.last30}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<p class="calm">
			Trends appear here as the days add up. Counting since {dayWordsYear(since)}.
		</p>
	{/if}
	<p class="fine">
		Counts only. Jobs filled is the share of jobs over the next eight weeks that have someone on
		them. Signed in is people who used the hub in the last 30 days.
	</p>
</article>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	.reading,
	.calm {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-base, 1rem);
		max-width: 62ch;
	}
	.calm {
		margin: 0;
	}
	h3 {
		margin: var(--s-3) 0 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.stackcharts {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
		gap: var(--s-6) var(--gutter);
	}
	.pair > div {
		min-width: 0;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: var(--s-3) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.sw {
		width: 14px;
		height: 14px;
		border-radius: var(--r-hair);
		display: inline-block;
	}
	.sw.hatch {
		background: repeating-linear-gradient(
			135deg,
			var(--c) 0 3px,
			color-mix(in srgb, var(--c) 30%, var(--sf)) 3px 6px
		);
	}

	/* ---------- print: US Letter, portrait, one page, black on white ---------- */
	.print-only {
		display: none;
	}
	@media print {
		@page {
			size: Letter portrait;
			margin: 0.6in;
		}
		:global(html),
		:global(body) {
			background: #fff !important;
			color: #000 !important;
			font-size: 11pt;
		}
		:global(.skip),
		:global(.side-slot),
		:global(.top-slot),
		:global(.head-slot),
		:global(.tabs),
		:global(.foot-slot) {
			display: none !important;
		}
		:global(.app),
		:global(.col),
		:global(.panel),
		:global(.page-wrap) {
			display: block !important;
			position: static !important;
			margin: 0 !important;
			padding: 0 !important;
			border: 0 !important;
			border-radius: 0 !important;
			box-shadow: none !important;
			background: #fff !important;
			min-height: 0 !important;
			height: auto !important;
			max-width: none !important;
			overflow: visible !important;
		}
		.screen-only {
			display: none !important;
		}
		.print-only {
			display: block;
			color: #000;
			font-size: 10.5pt;
			line-height: 1.35;
		}
		.print-only header {
			border-bottom: 2pt solid #000;
			padding-bottom: 6pt;
			margin-bottom: 12pt;
		}
		.church {
			margin: 0;
			font-size: 11pt;
			font-weight: 700;
			letter-spacing: 0.02em;
		}
		.print-only h1 {
			margin: 2pt 0;
			font-size: 24pt;
			line-height: 1.1;
			color: #000;
		}
		.range {
			margin: 0;
		}
		.figs {
			list-style: none;
			margin: 0 0 14pt;
			padding: 0;
			display: grid;
			grid-template-columns: repeat(5, 1fr);
			border: 1pt solid #000;
		}
		.figs li {
			padding: 8pt 6pt;
			border-left: 1pt solid #000;
			display: flex;
			flex-direction: column;
			gap: 2pt;
		}
		.figs li:first-child {
			border-left: 0;
		}
		.figs strong {
			font-size: 24pt;
			line-height: 1;
			font-variant-numeric: tabular-nums;
		}
		.figs span {
			font-weight: 700;
		}
		.figs small {
			font-size: 9pt;
		}
		.said {
			margin: 0 0 14pt;
			padding-left: 14pt;
			font-size: 12pt;
		}
		.said li {
			margin: 0 0 4pt;
		}
		.print-only h2 {
			margin: 12pt 0 4pt;
			font-size: 12pt;
			color: #000;
		}
		.print-only table {
			width: 100%;
			border-collapse: collapse;
			font-variant-numeric: tabular-nums;
		}
		.print-only th,
		.print-only td {
			border: 0.75pt solid #000;
			padding: 3pt 6pt;
			text-align: left;
		}
		.print-only thead th {
			background: #eee;
			-webkit-print-color-adjust: exact;
			print-color-adjust: exact;
		}
		.fine {
			margin: 14pt 0 0;
			font-size: 9pt;
		}
		.print-only .calm {
			color: #000;
		}
	}
</style>
