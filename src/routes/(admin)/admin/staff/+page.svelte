<script lang="ts">
	// Church overview (DESIGN.md "Church overview"): one calm, read-only page for the pastors.
	// Lead card: is this Sunday covered? Then who is serving, the open jobs in the next eight
	// weeks, training per job, a few counts and the guides, as tables. No buttons that change
	// anything, no contact details, and "Not heard yet" is a calm neutral state, never red.
	import { serviceName, jobName } from '#lib/catalog.js';
	import {
		Badge,
		Card,
		DataTable,
		EmptyState,
		KpiStrip,
		ListRow,
		ProgressBar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const o = $derived(data.overview);
	const s = $derived(o.sunday);
	const total = $derived(s.slots.length);
	const covered = $derived(total - s.open);

	type Job = 'sound' | 'pp' | 'stream' | 'cam';
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	const headline = $derived.by(() => {
		if (!s.date) return 'The rota has no Sundays in it yet.';
		if (s.open === 0)
			return `Every job has someone. ${s.confirmed} of ${total} have said they will be there.`;
		return `${plural(s.open, 'job still needs', 'jobs still need')} someone. The leaders are on it.`;
	});
	const STATUS = {
		confirmed: { words: 'Will be there', tone: 'ok' },
		'not-yet': { words: 'Not heard yet', tone: 'neutral' },
		open: { words: 'Needs someone', tone: 'warn' }
	} as const;

	type Slot = (typeof s.slots)[number];
	const slotCols: Column<Slot>[] = [
		{ key: 'service', label: 'Service', value: (x) => serviceName(x.service), role: 'meta' },
		{ key: 'job', label: 'Job', type: 'job', job: (x) => x.tone as Job, role: 'primary' },
		{
			key: 'who',
			label: 'Who',
			value: (x) => x.who ?? 'Nobody yet',
			role: 'secondary',
			minWidth: '7rem'
		},
		{
			key: 'status',
			label: 'State',
			type: 'chip',
			role: 'status',
			minWidth: '10rem',
			value: (x) => STATUS[x.status].words,
			tone: (x) => STATUS[x.status].tone
		}
	];

	const gaps = $derived(o.weeks.filter((w) => w.open > 0));
	type Week = (typeof gaps)[number];
	const weekCols: Column<Week>[] = [
		{ key: 'date', label: 'Sunday', type: 'date', role: 'primary', minWidth: '7rem' },
		{
			key: 'open',
			label: 'Jobs open',
			role: 'secondary',
			value: (w) => `${plural(w.open, 'job', 'jobs')}${w.special ? ' (special service)' : ''}`
		},
		{
			key: 'which',
			label: 'Which',
			role: 'meta',
			value: (w) =>
				w.openJobs.map((j) => `${j.job}, ${serviceName(j.service).toLowerCase()}`).join('; ')
		}
	];

	type Train = (typeof o.trainStats)[number];
	const trainColumns: Column<Train>[] = [
		{
			key: 'job',
			label: 'Job',
			type: 'job',
			job: (t) => t.tone as Job,
			value: (t) => t.job,
			role: 'primary'
		},
		{ key: 'trained', label: 'Trained', type: 'number', role: 'meta' },
		{ key: 'learning', label: 'Learning', type: 'number', role: 'meta' }
	];

	const facts = $derived([
		{ what: 'On the rota', n: plural(o.onRotaCount, 'person', 'people') },
		{ what: 'Trained on at least one job', n: plural(o.trainedCount, 'person', 'people') },
		{
			what: 'Asked to try a Sunday (last 30 days)',
			n: plural(o.enquiries30, 'person', 'people')
		}
	]);
	const factCols: Column<{ what: string; n: string }>[] = [
		{ key: 'what', label: 'Count', role: 'primary' },
		{ key: 'n', label: 'People', align: 'end', role: 'status' }
	];
	const h = $derived(data.health);
	const pct = (x: number) => `${Math.round(x * 100)}%`;
	const healthKpis = $derived([
		{
			label: 'Average share of Sundays',
			value: pct(h.avgShare),
			hint: `each person, ${h.year}; 1 in 3 is about 33%`,
			tone: h.avgShare > 0.5 ? 'bad' : h.avgShare > 1 / 3 ? 'warn' : 'ok'
		},
		{ label: 'Above 1 Sunday in 2', value: plural(h.above2, 'person', 'people') },
		{ label: 'On every Sunday', value: plural(h.everySunday, 'person', 'people') },
		{
			label: `Trained on ${jobName('sound')}`,
			value: `${h.soundTrained} of ${h.soundNeeded}`,
			hint: 'needed for 1 Sunday in 3',
			tone: h.soundTrained < h.soundNeeded ? 'warn' : 'ok'
		}
	] as const);
	const DECISION = {
		open: { words: 'Open', tone: 'neutral' },
		agreed: { words: 'Agreed', tone: 'info' },
		done: { words: 'Done', tone: 'ok' },
		dropped: { words: 'Dropped', tone: 'neutral' }
	} as const;
	type Guide = (typeof o.guides)[number];
	const guideCols: Column<Guide>[] = [
		{ key: 'title', label: 'Guide', role: 'primary' },
		{ key: 'summary', label: 'About', role: 'secondary' }
	];
</script>

<ContentHeader
	status="Read only. The same numbers the leaders see, without anyone's contact details."
/>

<div class="dash">
	{#if data.clipsWaiting}
		<Card class="s-12" pad="flush" title="Waiting for you" sem="social">
			<ul class="ui-list">
				<ListRow
					title="{data.clipsWaiting} sermon {data.clipsWaiting === 1
						? 'clip is'
						: 'clips are'} waiting for the preacher's OK"
					meta={data.clipsHref
						? 'The Creative team marked them. Open the list to give the OK.'
						: 'The Creative team marked them. A leader can open the list with you.'}
					href={data.clipsHref ?? undefined}
				/>
			</ul>
		</Card>
	{/if}
	<Card class="s-12" pad="lg" title={s.date ? `This Sunday, ${fmtDay(s.date)}` : 'This Sunday'}>
		<p><strong>{headline}</strong></p>
		{#if s.date}
			<KpiStrip
				label="This Sunday in numbers"
				items={[
					{
						label: `Jobs with someone, of ${total}`,
						value: covered,
						tone: s.open ? 'neutral' : 'ok'
					},
					{ label: 'Said they will be there', value: s.confirmed, tone: 'ok' },
					{ label: 'Not heard yet', value: s.notYet },
					{ label: 'Need someone', value: s.open, tone: s.open ? 'warn' : 'neutral' }
				]}
			/>
		{/if}
	</Card>

	<Card
		class="s-7 m-12"
		pad="flush"
		title="Who is serving"
		figure={s.date ? fmtDay(s.date) : undefined}
	>
		<DataTable columns={slotCols} rows={s.slots} rowKey={(x) => x.key} caption="Who is serving">
			{#snippet empty()}
				<EmptyState title="Nothing on the rota yet" icon="calendar">
					The team list shows here once the rota has this Sunday in it.
				</EmptyState>
			{/snippet}
		</DataTable>
	</Card>

	<Card
		class="s-5 m-12"
		pad="flush"
		title="Open jobs, next 8 weeks"
		figure={o.openTotal ? `${o.openTotal} of ${o.neededTotal}` : 'None'}
		figureTone={o.openTotal ? 'warn' : 'ok'}
	>
		<DataTable
			columns={weekCols}
			rows={gaps}
			rowKey={(w) => w.date}
			caption="Open jobs, next 8 weeks"
		>
			{#snippet empty()}
				<p>Every job has someone for the next eight weeks.</p>
			{/snippet}
		</DataTable>
	</Card>

	<Card
		class="s-6 m-12"
		pad="flush"
		title="Trained on each job"
		figure={plural(o.trainedCount, 'person', 'people')}
	>
		<DataTable
			columns={trainColumns}
			rows={o.trainStats}
			rowKey={(t) => t.job}
			caption="Trained on each job"
		/>
	</Card>

	<Card class="s-6 m-12" pad="flush" title="The team at a glance">
		<DataTable
			columns={factCols}
			rows={facts}
			rowKey={(f) => f.what}
			caption="The team at a glance"
		/>
	</Card>

	<Card class="s-12" pad="lg" title="How stretched the team is">
		<KpiStrip label="Rota health" items={[...healthKpis]} />
		<KpiStrip
			label="What to watch"
			items={[
				{
					label: 'Jobs short of people',
					value: h.jobsUnderThree,
					hint: 'fewer than three people trained to do it alone',
					tone: h.jobsUnderThree ? 'warn' : 'ok'
				},
				{
					label: 'People over their share',
					value: h.peopleOverAsked,
					hint: 'down for more than two Sundays in a month, or more than they asked',
					tone: h.peopleOverAsked ? 'warn' : 'ok'
				},
				{
					label: 'Open jobs nobody fits',
					value: h.cannotFill,
					hint: 'in the next eight weeks',
					tone: h.cannotFill ? 'warn' : 'ok'
				}
			]}
		/>
	</Card>

	{#if h.goal}
		<Card
			class="s-6 m-12"
			pad="lg"
			title="New volunteers"
			figure="{h.goal.joined} of {h.goal.target}"
		>
			<ProgressBar
				value={h.goal.joined}
				max={h.goal.target}
				label="Joined since {fmtDay(h.goal.since)}, {h.goal.soundTarget} of them for {jobName(
					'sound'
				)}. {plural(h.goal.daysLeft, 'day', 'days')} to {fmtDay(h.goal.by)}."
			/>
		</Card>
	{/if}

	{#if data.decisions.length}
		<Card class="s-6 m-12" pad="flush" title="Decisions">
			<ul class="ui-list">
				{#each data.decisions as d (d.id)}
					<ListRow title={d.title} meta={d.by ? `By ${fmtDay(d.by)}` : undefined}>
						{#snippet trailing()}
							<Badge tone={DECISION[d.status].tone}>{DECISION[d.status].words}</Badge>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}

	<Card class="s-12" pad="flush" title="Guides" link={{ href: '/wiki', label: 'All guides' }}>
		<DataTable
			columns={guideCols}
			rows={o.guides}
			rowKey={(g) => g.href}
			href={(g) => g.href}
			caption="Guides"
		>
			{#snippet empty()}<p>The team's guides will show here.</p>{/snippet}
		</DataTable>
	</Card>
</div>
