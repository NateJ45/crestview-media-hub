<script lang="ts">
	// Speed (docs/REFERENCE.md "Insights", DESIGN.md "Insights pages"): the hub timed on the team's
	// own devices, one session in four (#lib/vitals.ts). Phones and computers apart, each measure a
	// card with a table per page (median, p75, p95) and a verdict chip that always says its word.
	// Day counts only; nobody is named and no page address carries an id.
	import { dashBuild } from '#lib/dash-build.js';
	import { BarChart, Card, DataTable, EmptyState, KpiStrip } from '#lib/components/ui/index.js';
	import Facts from '#lib/components/admin/Facts.svelte';
	import type { Column } from '#lib/components/ui/data-table.js';
	import {
		METRIC_WORDS,
		SPEED_LIMITS,
		SPEED_METRICS,
		VERDICT_TONE,
		VERDICT_WORDS,
		speedMs,
		type SpeedDevice,
		type SpeedMetric
	} from '#lib/speed.js';
	import type { SpeedRow } from '#lib/speed.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	dashBuild();

	const report = $derived(data.report);
	const DEVICE_WORDS: Record<SpeedDevice, string> = { phone: 'phones', desktop: 'computers' };
	const plural = (n: number, [one, many]: [string, string]) =>
		`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

	const overall = (device: SpeedDevice, metric: SpeedMetric) =>
		report.overall.find((r) => r.device === device && r.metric === metric) ?? null;
	const rowsFor = (device: SpeedDevice, metric: SpeedMetric) =>
		report.rows.filter((r) => r.device === device && r.metric === metric).slice(0, 15);

	const kpi = (label: string, device: SpeedDevice, metric: SpeedMetric, at: 'p50' | 'p75') => {
		const o = overall(device, metric);
		const v = o?.[at] ?? null;
		return {
			label,
			value: speedMs(v),
			hint: o
				? `${at === 'p50' ? 'Median' : 'Three in four under this'} · ${VERDICT_WORDS[o.verdict]}`
				: 'Nothing timed yet',
			tone: o?.verdict === 'slow' ? ('warn' as const) : ('neutral' as const)
		};
	};
	const kpis = $derived([
		kpi('Tap to page, phones', 'phone', 'tap', 'p50'),
		kpi('Tap to page, computers', 'desktop', 'tap', 'p50'),
		kpi('Slowest press, phones', 'phone', 'inp', 'p75'),
		kpi('Opening the hub, phones', 'phone', 'load', 'p50')
	]);

	const short = (iso: string) => {
		const d = new Date(`${iso}T12:00:00Z`);
		return {
			label: String(d.getUTCDate()),
			sub: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
			long: d.toLocaleDateString('en-US', {
				weekday: 'long',
				month: 'long',
				day: 'numeric',
				timeZone: 'UTC'
			})
		};
	};
	const dayBars = (device: SpeedDevice) =>
		report.days
			.filter((d) => d.device === device && d.metric === 'tap' && d.p50 !== null)
			.map((d) => ({ ...short(d.day), value: d.p50 ?? 0 }));
	// The last seven days only: fourteen bars with their numbers do not fit a phone (the tables keep 14).
	const phoneDays = $derived(dayBars('phone').slice(-7));

	const NET_WORDS = {
		'4g': 'Fast mobile or wifi (4G)',
		'3g': '3G',
		'2g': '2G',
		unknown: 'Not said'
	};
	const netFacts = $derived(
		(['phone', 'desktop'] as const).flatMap((device) => {
			const rows = report.nets.filter((n) => n.device === device);
			const all = rows.reduce((a, b) => a + b.n, 0);
			return rows
				.sort((a, b) => b.n - a.n)
				.map((n) => ({
					label: `${NET_WORDS[n.net]}, ${DEVICE_WORDS[device]}`,
					value: `${Math.round((n.n / all) * 100)}%`,
					hint: plural(n.n, ['timing', 'timings'])
				}));
		})
	);

	// Short headers and the unit in each cell, so the six columns stay readable.
	const time = (key: 'p50' | 'p75' | 'p95', label: string): Column<SpeedRow> => ({
		key,
		label,
		align: 'end',
		minWidth: '4.5rem',
		value: (r) => speedMs(r[key])
	});
	const columns = (metric: SpeedMetric): Column<SpeedRow>[] => [
		{ key: 'label', label: 'Page', role: 'primary', minWidth: '8rem' },
		{
			key: 'verdict',
			label: 'Feels',
			type: 'chip',
			role: 'status',
			minWidth: '6.5rem',
			value: (r) => VERDICT_WORDS[r.verdict],
			tone: (r) => VERDICT_TONE[r.verdict]
		},
		{ ...time('p50', 'Median'), role: 'secondary' },
		time('p75', '3 in 4 under'),
		time('p95', '19 in 20 under'),
		{
			key: 'n',
			label: METRIC_WORDS[metric].unit[1][0].toUpperCase() + METRIC_WORDS[metric].unit[1].slice(1),
			type: 'number'
		}
	];

	const limits = (m: SpeedMetric) =>
		`Quick when three in four are under ${speedMs(SPEED_LIMITS[m][0])}, fine under ${speedMs(SPEED_LIMITS[m][1])}, slow over that.`;
	const status = $derived(
		report.total
			? `${plural(report.total, ['timing', 'timings'])} over the last 14 days, from about one visit in four.`
			: 'Nothing timed yet.'
	);
</script>

<AdminHeader {status} />

<div class="dash">
	{#if !report.total}
		<Card class="s-12" label="Speed">
			<EmptyState title="Timings start as people use the hub" icon="gauge" kind="nobody">
				About one visit in four is timed on the phone or computer it happens on. The first numbers
				show here within a day.
			</EmptyState>
		</Card>
	{:else}
		<KpiStrip label="Speed over the last 14 days" items={kpis} />

		<Card class="s-7 m-12" sem="trend" title="Taps on phones, the last 7 days" figure="Median, ms">
			<BarChart
				data={phoneDays}
				caption="Median time from a tap to the page drawn, on phones, each day"
				unit={['millisecond', 'milliseconds']}
				height={180}
				current={phoneDays.length - 1}
				empty="Two days of phone taps draw a chart here."
			/>
		</Card>

		<Card class="s-5 m-12" title="How to read it">
			<Facts
				label="What each measure means, then the connections timed"
				items={[
					...SPEED_METRICS.map((m) => ({
						label: METRIC_WORDS[m].title,
						value: speedMs(SPEED_LIMITS[m][0]),
						hint: limits(m)
					})),
					...netFacts
				]}
			/>
		</Card>

		{#each SPEED_METRICS as metric (metric)}
			{#each ['phone', 'desktop'] as const as device (device)}
				{@const rows = rowsFor(device, metric)}
				{@const o = overall(device, metric)}
				<Card
					class="s-12"
					pad="flush"
					title="{METRIC_WORDS[metric].title}, {DEVICE_WORDS[device]}"
					figure={o ? `${speedMs(o.p50)} median · ${VERDICT_WORDS[o.verdict]}` : undefined}
					figureTone={o?.verdict === 'slow' ? 'warn' : 'default'}
				>
					{#if rows.length}
						<DataTable
							columns={columns(metric)}
							{rows}
							rowKey={(r) => r.route}
							caption="{METRIC_WORDS[metric].title} on {DEVICE_WORDS[device]}, by page"
							captionHidden
						/>
					{:else}
						<EmptyState variant="line" title="Nothing timed on {DEVICE_WORDS[device]} yet." />
					{/if}
				</Card>
			{/each}
		{/each}
	{/if}
</div>
