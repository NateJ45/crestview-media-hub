<script lang="ts">
	// Report template (docs/DESIGN.md "Report"): five headline numbers each with the change
	// since the period start, one chart per question with a sentence under the title, a period
	// switch, a plain data table, and a one-page print version for church leadership.
	// Counts only: the stored stats hold no names. Collection starts the day this shipped,
	// so with fewer than two days there is no trend, just today's numbers and a calm line.
	import { AreaChart, BarChart, Button, Card, KpiStrip, Table } from '#lib/components/ui/index.js';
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
	import { helpfulSummary } from '#lib/wiki/helpful.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { dateParts, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let days = $state<PeriodDays>(90);
	const period = $derived(PERIODS.find((p) => p.days === days)!);
	const inP = $derived(inPeriod(data.rows, data.today, days));
	const base = $derived(baseline(data.rows, data.today, days));
	const heads = $derived(headlines(data.current, base));
	const hasTrend = $derived(inP.length >= 2);
	const since = $derived(countingSince(data.rows) ?? data.today);
	const sentences = $derived(reportSentences(data.current));
	const first = $derived(inP[0]);

	const tone = {
		sound: 'var(--soundsolid)',
		pp: 'var(--ppsolid)',
		stream: 'var(--streamsolid)',
		cam: 'var(--camsolid)'
	};
	const JOBS = [
		{ key: 'sound', name: 'Sound' },
		{ key: 'pp', name: 'ProPresenter' },
		{ key: 'stream', name: 'Stream' },
		{ key: 'cam', name: 'Camera' }
	] as const;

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
			label: j.key === 'pp' ? 'Pro' : j.name,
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
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const rateWords = (v: number | null) => (v === null ? 'none' : `${v}%`);
	const thenNow = (a: number, b: number) => `${a} then, ${b} now`;
	const range = $derived(
		`${dayWords(since > periodStart(data.today, days) ? since : periodStart(data.today, days))} to ${dayWordsYear(data.today)}`
	);
</script>

<div class="screen-only">
	<AdminHeader>
		{#snippet actions()}
			<Button icon="slides" onclick={() => window.print()}>Print this report</Button>
		{/snippet}
	</AdminHeader>
</div>

<div class="adm-gap screen-only">
	<div class="adm-toolbar bar">
		<div class="adm-toggle" role="group" aria-label="Period">
			{#each PERIODS as p (p.days)}
				<button type="button" aria-pressed={days === p.days} onclick={() => (days = p.days)}>
					{p.label}
				</button>
			{/each}
		</div>
		<span class="adm-meta">
			{#if base}Compared with {dayWords(base.day)}, the earliest day in this period.{:else}Counting
				since {dayWordsYear(since)}.{/if}
		</span>
		<span class="spacer"></span>
		<Button variant="secondary" size="md" icon="arrow-down" href="/admin/report/csv" download>
			Download the numbers (CSV)
		</Button>
	</div>

	<div class="dash">
		<KpiStrip
			label="Headline numbers for today"
			items={heads.map((h) => ({
				label: h.label,
				value: h.value,
				hint: h.change || h.hint,
				tone: h.key === 'open' ? (data.current.weeks8.open > 0 ? 'warn' : 'ok') : 'neutral'
			}))}
		/>

		{#if !hasTrend}
			<Card class="s-12" label="Trends">
				<p class="calm">
					Trends appear here as the days add up. Counting since {dayWordsYear(since)}.
				</p>
			</Card>
		{:else}
			<Card
				class="s-6 m-12"
				title="Jobs filled over time"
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
					current={fillPts.length - 1}
					color="var(--sky)"
				/>
			</Card>

			<Card class="s-6 m-12" title="People on the rota and trained">
				<p class="reading">
					On the rota: {thenNow(first.people.onRota, data.current.people.onRota)}. Trained on a job:
					{thenNow(first.people.trainedAny, data.current.people.trainedAny)}.
				</p>
				<div class="stackcharts">
					<h3>On the rota</h3>
					<AreaChart
						data={rotaPts}
						caption="People on the rota, by day"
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
			</Card>

			<Card class="s-5 m-12" title="Trained on each job">
				<p class="reading">People trained on each job today. Striped means still learning.</p>
				<BarChart
					data={jobBars}
					caption="People trained and still learning, by job"
					unit={['person', 'people']}
					solid
					height={190}
				/>
			</Card>

			<Card class="s-7 m-12" title="Who confirmed, Sunday by Sunday">
				<p class="reading">For each Sunday, the last count taken on or before that day.</p>
				{#if sundayBars.length === 0}
					<p class="calm">No Sunday has been counted yet.</p>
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

			<Card class="s-12" title="Finding cover" figure="Last 90 days">
				<p class="reading">
					"I can't make it" sent from the hub, and asks made from the gaps card on the overview.
					Time to fill runs from the "can't make it" (or the first ask) to the yes.
				</p>
				<dl class="cover-nums">
					<div>
						<dt>Can't make it</dt>
						<dd>{data.cover.declines}</dd>
					</div>
					<div>
						<dt>Asks sent</dt>
						<dd>{data.cover.sent}</dd>
					</div>
					<div>
						<dt>Filled by an ask</dt>
						<dd>{data.cover.filled}</dd>
					</div>
					<div>
						<dt>Said no</dt>
						<dd>{data.cover.saidNo}</dd>
					</div>
					<div>
						<dt>No answer in 48 hours</dt>
						<dd>{data.cover.noAnswer}</dd>
					</div>
					<div>
						<dt>Typical time to fill</dt>
						<dd>
							{data.cover.medianHours === null
								? 'None yet'
								: data.cover.medianHours < 1
									? 'Under an hour'
									: `${data.cover.medianHours} hours`}
						</dd>
					</div>
				</dl>
			</Card>

			<Card class="s-12" title="Enquiries and swaps each month">
				<p class="reading">
					Sign-ups from the Try a Sunday form, and swaps in the rota Sheet's Swap Log (which keeps
					only its newest 50).
				</p>
				<div class="pair">
					<div>
						<h3>Enquiries</h3>
						<BarChart
							data={monthBars('enquiries')}
							caption="Try a Sunday enquiries, by month"
							unit={['enquiry', 'enquiries']}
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

			<Card class="s-12" title="The numbers" pad="flush">
				<Table
					caption="Counts across {period.words}, a few days spread across it. The CSV has every day."
					stack
				>
					<thead>
						<tr>
							<th>Day</th>
							<th>Jobs filled</th>
							<th>Open slots</th>
							<th>On the rota</th>
							<th>Trained</th>
							<th>Signed in (30 days)</th>
							<th>Confirmed</th>
							<th>Not yet</th>
							<th>Can't make it</th>
						</tr>
					</thead>
					<tbody>
						{#each tableRows as r (r.day)}
							<tr>
								<th scope="row" data-label="Day">{fmtDay(r.day)}</th>
								<td data-label="Jobs filled">{rateWords(r.weeks8.rate)}</td>
								<td data-label="Open slots">{r.weeks8.open}</td>
								<td data-label="On the rota">{r.people.onRota}</td>
								<td data-label="Trained">{r.people.trainedAny}</td>
								<td data-label="Signed in (30 days)">{r.signIns.last30}</td>
								<td data-label="Confirmed">{r.confirmations.confirmed}</td>
								<td data-label="Not yet">{r.confirmations.notYet}</td>
								<td data-label="Can't make it">{r.confirmations.cant}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			</Card>
		{/if}

		<Card
			class="s-6 m-12"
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
					{use.interactions === 1 ? 'tap' : 'taps'} on a service, a job's cues or the running order. Counts
					only, never who.
				{/if}
			</p>
			<BarChart
				data={useBars}
				caption="Opens of the usual order and taps inside it, by week"
				unit={['time', 'times']}
				solid
				height={140}
			/>
			<p class="key">
				<span><i class="sw" style:background="var(--sky)"></i>Opened</span>
				<span><i class="sw hatch" style:--c="var(--sky)"></i>Switched or jumped</span>
			</p>
		</Card>

		<Card
			class="s-6 m-12"
			title="Did the guides help?"
			figure={plural(answers, 'answer', 'answers')}
		>
			{#if answers === 0}
				<p class="reading">
					Nobody has answered "Did this guide help?" in {period.words} yet. It counts Yes and No taps
					only, never who.
				</p>
			{:else}
				<p class="reading">
					{plural(helped.yes, 'Yes', 'Yes answers')} and {plural(helped.no, 'No', 'No answers')} in
					{period.words}. Counts only, never who, and one tap per guide per day from each place.
				</p>
				{#if helped.improve.length}
					<h3 class="gh">Guides to improve</h3>
					<ul class="glist">
						{#each helped.improve as g (g.id)}
							<li>
								<a href="/admin/wiki/{g.id}">{g.title}</a>
								<span class="gn">
									{plural(g.no, 'No', 'No answers')}{#if g.yes}, {plural(g.yes, 'Yes', 'Yes')}{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
				{#if helped.helpful.length}
					<h3 class="gh">Most helpful</h3>
					<ul class="glist">
						{#each helped.helpful as g (g.id)}
							<li>
								<a href="/wiki/{g.slug}">{g.title}</a>
								<span class="gn">{plural(g.yes, 'Yes', 'Yes')}</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</Card>

		<Card class="s-12" title="Searched for, not found" figure="Last 90 days">
			{#if data.misses.length === 0}
				<p class="reading">
					Every search in the last 90 days found something. Only the words are kept, never who
					searched, and names are left out.
				</p>
			{:else}
				<p class="reading">
					What people typed into search that found nothing, most often first. These are the guides
					worth writing next. Only the words are kept, never who searched, and names are left out.
				</p>
				<ul class="glist">
					{#each data.misses as m (m.words)}
						<li>
							<span class="miss">{m.words}</span>
							<span class="gn">{plural(m.n, 'time', 'times')}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>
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
					<th>Day</th><th>Jobs filled</th><th>Open slots</th><th>On the rota</th><th>Trained</th>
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
	/* Finding cover: six counts in a wrapping grid, big figures, labels above. */
	.cover-nums {
		margin: var(--s-4) 0 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: var(--s-3);
	}
	.cover-nums > div {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.cover-nums dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.cover-nums dd {
		margin: var(--s-1) 0 0;
		font-size: var(--t-xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.bar {
		margin-bottom: 0;
	}
	.spacer {
		flex: 1 1 0;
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
		font-weight: 700;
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
	.gh {
		margin: var(--s-4) 0 var(--s-2);
		font-size: var(--t-base);
		font-weight: 700;
	}
	.glist {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.glist li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	.glist a {
		font-weight: 600;
		color: var(--acc);
		text-underline-offset: 3px;
	}
	.miss {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.gn {
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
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
		border-radius: 3px;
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
