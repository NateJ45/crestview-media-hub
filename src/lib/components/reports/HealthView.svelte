<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	import { dashBuild } from '#lib/dash-build.js';
	// Rota health (docs/DESIGN.md "Page templates", Rota health): a summary band, then one
	// headed card per question: how many Sundays each person carries (this year against last),
	// the longest runs, the bench per job and the chance a Sunday is short, the recruiting goal,
	// a what-if for team size, and the decisions the coordinators are working through.
	// The card bodies live in src/lib/components/health.
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import {
		Card,
		EmptyState,
		KpiStrip,
		Skeleton,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import Fold from '#lib/components/admin/Fold.svelte';
	import BenchBody from '#lib/components/health/BenchBody.svelte';
	import Decisions from '#lib/components/health/Decisions.svelte';
	import GoalBody from '#lib/components/health/GoalBody.svelte';
	import LoadBody from '#lib/components/health/LoadBody.svelte';
	import RunsBody from '#lib/components/health/RunsBody.svelte';
	import WatchCards from '#lib/components/health/WatchCards.svelte';
	import WhatIf from '#lib/components/health/WhatIf.svelte';
	import type { Answer } from '#lib/components/health/answer.js';
	import { plural } from '#lib/components/health/dates.js';
	import { PACE_TONE, paceOf } from '#lib/rota-health.js';
	import ArrivalsCard from '#lib/components/admin/ArrivalsCard.svelte';
	import ConfirmCard from '#lib/components/admin/ConfirmCard.svelte';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import ShowMenu from './ShowMenu.svelte';
	import type { AvHealthData, ReportsNav } from './types.js';

	let {
		health: data,
		nav,
		form
	}: { health: AvHealthData; nav: ReportsNav; form?: unknown } = $props();
	// Builds in on the first visit this session (DESIGN.md "Dashboards build in").
	dashBuild();
	const answer = $derived((form ?? null) as Answer | null);

	const report = $derived(data.report);
	const team = $derived(report.team);
	const prevTeam = $derived(report.prevTeam);
	const hasRows = $derived(team.serviceDays > 0 || report.people.length > 0);
	const pct = (v: number) => `${Math.round(v * 100)}%`;

	const yearOptions = $derived(report.years.map((y) => ({ value: String(y), label: String(y) })));
	// The two views are URL-driven (?view=planning), like the Training views; the year rides along.
	// `?view=` is the report's, so this page's own switch is `?healthView=`.
	const view = $derived(
		page.url.searchParams.get('healthView') === 'planning' ? 'planning' : 'load'
	);
	let viewValue = $state('load');
	$effect(() => {
		viewValue = view;
	});
	// The part and the team ride along (?show=health&team=...), so only these two keys change.
	const href = (v: string, year: string | null) => {
		const q = new URLSearchParams(page.url.search);
		if (v === 'planning') q.set('healthView', v);
		else q.delete('healthView');
		if (year) q.set('year', year);
		else q.delete('year');
		return `?${q}`;
	};
	const pickYear = (y: string) => goto(href(view, y), { reset: false });
	const pickView = (v: string) =>
		goto(href(v, page.url.searchParams.get('year')), { reset: false });
	// Another year reloads the whole report from the mirror: a Skeleton stands in meanwhile.
	const switching = $derived(
		navigating.to?.route.id === page.route.id &&
			navigating.to.url.searchParams.get('year') !== page.url.searchParams.get('year')
	);

	const sound = $derived(data.bench.find((b) => b.job === 'sound'));
	const kpis = $derived([
		{
			label: 'Average share of Sundays',
			value: pct(team.avgShare),
			hint: prevTeam
				? `Was ${pct(prevTeam.avgShare)} in ${prevTeam.year}`
				: `Of ${plural(team.serviceDays, 'service day', 'service days')}`,
			tone: PACE_TONE[paceOf(team.avgShare)]
		},
		{
			label: 'Above 1 in 2',
			value: team.above2,
			hint: `Of ${plural(team.people, 'person', 'people')}, more than every other Sunday`,
			tone: team.above2 ? ('warn' as const) : ('neutral' as const)
		},
		{
			label: 'On every Sunday',
			value: team.everySunday,
			hint: team.everySunday
				? `All ${team.serviceDays} service days, no Sunday off`
				: 'Everyone has a Sunday off',
			tone: team.everySunday ? ('warn' as const) : ('neutral' as const)
		},
		{
			label: `${jobName('sound')} trained`,
			value: sound?.trained ?? 0,
			hint: sound ? `Of ${sound.needed} needed for about 1 Sunday in 3 each` : 'No sound rows yet',
			tone: sound && sound.trained >= sound.needed ? ('neutral' as const) : ('warn' as const)
		}
	]);
	const perSunday = $derived(data.bench.reduce((n, b) => n + b.perSunday, 0));
</script>

<AdminHeader
	title={nav.shows.length > 1 ? 'Reports' : 'Rota health'}
	status={hasRows
		? `${report.year}: ${plural(team.serviceDays, 'service day', 'service days')}, ${plural(team.people, 'person', 'people')} serving.`
		: undefined}
/>

<Toolbar label="What to show">
	{#snippet start()}
		<ShowMenu show="health" shows={nav.shows} team={nav.team} teams={nav.teams} />
		<span data-tour="health-view">
			<ViewMenu
				label="View"
				options={[
					{ value: 'load', label: 'Load' },
					{ value: 'planning', label: 'Planning' }
				]}
				value={viewValue}
				onpick={pickView}
			/>
		</span>
		{#if yearOptions.length > 1}
			<ViewMenu label="Year" options={yearOptions} value={String(report.year)} onpick={pickYear} />
		{/if}
	{/snippet}
</Toolbar>

<Skeleton loading={switching} variant="dash" label="Loading that year">
	<div class="dash">
		{#if data.arrivals}
			<div class="s-12">
				<ArrivalsCard board={data.arrivals} day={fmtDay(data.arrivals.date)} />
			</div>
		{/if}
		{#if data.confirm?.date}
			<ConfirmCard class="s-12" card={data.confirm} day={fmtDay(data.confirm.date)} />
		{/if}
		{#if !hasRows}
			<Card class="s-12" label="Rota health">
				<EmptyState title="No Sundays yet" icon="calendar">
					Once there are Sundays on the schedule, each person's Sundays, the bench and the runs show
					here.
				</EmptyState>
			</Card>
		{:else}
			<KpiStrip tour="health-kpis" label="Rota health for {report.year}" items={kpis} />

			{#if view === 'load'}
				<!-- On a phone each question is a bar that opens in place (the first is open); from 900px
				     they are the cards they always were. -->
				<Fold
					fill
					class="s-7 m-12"
					tour="health-load"
					title="Sundays each person serves"
					figure="{report.year} against {report.year - 1}"
					open
				>
					<Card
						sem="people"
						title="Sundays each person serves"
						figure="{report.year} against {report.year - 1}"
					>
						<LoadBody {report} />
					</Card>
				</Fold>

				<Fold fill class="s-5 m-12" title="Longest runs">
					<Card sem="trend" title="Longest runs">
						<RunsBody people={report.people} year={report.year} />
					</Card>
				</Fold>

				<Fold
					class="s-12"
					title="Worth a look"
					figure={plural(
						data.solo.length + data.heavy.length + data.unfilled.length,
						'thing',
						'things'
					)}
				>
					<div class="dash">
						<WatchCards solo={data.solo} heavy={data.heavy} unfilled={data.unfilled} {answer} />
					</div>
				</Fold>

				<Fold class="s-12" tour="health-bench" title="Bench by job" figure="Trained of needed">
					<Card sem="training-by-job" title="Bench by job" figure="Trained of needed">
						<BenchBody bench={data.bench} awayRate={data.awayRate} />
					</Card>
				</Fold>
			{:else}
				<Card
					class="s-6 m-12"
					sem="target"
					title="Recruiting goal"
					link={{ href: '/admin/enquiries', label: 'Sign-ups' }}
				>
					<GoalBody goal={data.goal} {sound} {answer} today={data.today} />
				</Card>

				<Card class="s-6 m-12" sem="swaps" title="What if">
					<WhatIf teamSize={data.teamSize} {perSunday} awayRate={data.awayRate} />
				</Card>

				<Card
					class="s-12"
					sem="checklists"
					title="Decisions"
					figure={plural(data.decisions.length, 'item', 'items')}
				>
					<Decisions decisions={data.decisions} {answer} />
				</Card>
			{/if}
		{/if}
	</div>
</Skeleton>
