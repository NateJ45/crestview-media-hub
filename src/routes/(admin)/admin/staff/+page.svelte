<script lang="ts">
	// Church overview (DESIGN.md "Church overview"): one calm, read-only page for the pastors.
	// Lead card: is this Sunday covered? Then who is serving, the open jobs in the next eight
	// weeks, training per job, a few counts and the guides. No buttons that change anything,
	// no contact details, and "Not heard yet" is a calm neutral state, never red.
	import { Badge, Card, EmptyState, KpiStrip } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { dateParts, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const o = $derived(data.overview);
	const s = $derived(o.sunday);
	const total = $derived(s.slots.length);
	const covered = $derived(total - s.open);

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';
	const tone = (t: string) => t as Tone;
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	const headline = $derived.by(() => {
		if (!s.date) return 'The rota has no Sundays in it yet.';
		if (s.open === 0)
			return `Every job has someone. ${s.confirmed} of ${total} have said they will be there.`;
		return `${plural(s.open, 'job still needs', 'jobs still need')} someone. The coordinators are on it.`;
	});
	const services = $derived(
		(['Traditional', 'Contemporary'] as const)
			.map((name) => ({ name, slots: s.slots.filter((x) => x.service === name) }))
			.filter((g) => g.slots.length)
	);
	const gaps = $derived(o.weeks.filter((w) => w.open > 0));
	const STATUS = {
		confirmed: { words: 'Will be there', tone: 'ok' },
		'not-yet': { words: 'Not heard yet', tone: 'neutral' },
		open: { words: 'Needs someone', tone: 'warn' }
	} as const;
</script>

<AdminHeader />

<div class="dash">
	<Card
		class="s-12 lead"
		pad="lg"
		title={s.date ? `This Sunday, ${fmtDay(s.date)}` : 'This Sunday'}
	>
		<p class="headline">{headline}</p>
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

	<Card class="s-7 m-12" title="Who is serving" figure={s.date ? fmtDay(s.date) : undefined}>
		{#if !services.length}
			<EmptyState title="Nothing on the rota yet" icon="calendar">
				The team list shows here once the rota has this Sunday in it.
			</EmptyState>
		{:else}
			{#each services as g (g.name)}
				<h3 class="svc">{g.name} service</h3>
				<ul class="rows">
					{#each g.slots as x (x.key)}
						<li class="row">
							<Badge tone={tone(x.tone)}>{x.job}</Badge>
							<span class="who" class:none={!x.who}>{x.who ?? 'Nobody yet'}</span>
							<Badge tone={STATUS[x.status].tone} dot>{STATUS[x.status].words}</Badge>
						</li>
					{/each}
				</ul>
			{/each}
		{/if}
	</Card>

	<Card
		class="s-5 m-12"
		title="Open jobs, next 8 weeks"
		figure={o.openTotal ? `${o.openTotal} of ${o.neededTotal}` : 'None'}
		figureTone={o.openTotal ? 'warn' : 'ok'}
	>
		{#if gaps.length === 0}
			<p class="calm">Every job has someone for the next eight weeks.</p>
		{:else}
			<ul class="weeks">
				{#each gaps as w (w.date)}
					{@const d = dateParts(w.date)}
					<li class="week">
						<span class="date" aria-hidden="true">
							<span class="mon">{d.month}</span>
							<span class="num">{d.day}</span>
						</span>
						<span class="what">
							<span class="visually-hidden">{fmtDay(w.date)}: </span>
							<strong>{plural(w.open, 'job open', 'jobs open')}</strong>
							{#if w.special}<span class="adm-muted"> (special service)</span>{/if}
							<span class="jobs">
								{#each w.openJobs as j, i (i)}
									<Badge tone={tone(j.tone)}>{j.job}, {j.service.toLowerCase()}</Badge>
								{/each}
							</span>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card
		class="s-6 m-12"
		title="Trained on each job"
		figure={plural(o.trainedCount, 'person', 'people')}
	>
		<ul class="rows">
			{#each o.trainStats as t (t.job)}
				<li class="row">
					<Badge tone={tone(t.tone)}>{t.job}</Badge>
					<span class="who">{t.trained} trained</span>
					<span class="adm-muted">{t.learning ? `${t.learning} learning` : ''}</span>
				</li>
			{/each}
		</ul>
	</Card>

	<Card class="s-6 m-12" title="The team at a glance">
		<dl class="facts">
			<div>
				<dt>On the rota</dt>
				<dd>{plural(o.onRotaCount, 'person', 'people')}</dd>
			</div>
			<div>
				<dt>Trained on at least one job</dt>
				<dd>{plural(o.trainedCount, 'person', 'people')}</dd>
			</div>
			<div>
				<dt>Asked to try a Sunday (last 30 days)</dt>
				<dd>{plural(o.enquiries30, 'person', 'people')}</dd>
			</div>
		</dl>
	</Card>

	<Card class="s-12" title="Guides" link={{ href: '/wiki', label: 'All guides' }}>
		{#if o.guides.length === 0}
			<p class="calm">The team's guides will show here.</p>
		{:else}
			<ul class="guides">
				{#each o.guides as g (g.href)}
					<li>
						<a class="guide" href={g.href}>
							<strong>{g.title}</strong>
							{#if g.summary}<span class="adm-muted">{g.summary}</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
</div>

<style>
	.headline {
		font-size: var(--t-lg);
		font-weight: 700;
		line-height: 1.35;
		margin: 0 0 var(--s-5);
		max-width: 40ch;
		color: var(--ink);
	}
	.svc {
		font-size: var(--t-md);
		margin: var(--s-4) 0 var(--s-2);
	}
	.svc:first-child {
		margin-top: 0;
	}
	.rows,
	.weeks,
	.guides {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		min-height: 52px;
		padding: var(--s-2) 0;
		border-top: 1px solid var(--line);
	}
	.row:first-child {
		border-top: 0;
	}
	@media (min-width: 560px) {
		.row > :global(:first-child) {
			min-width: 8.5rem;
		}
	}
	.who {
		font-weight: 700;
		flex: 1 1 5rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.who.none {
		font-weight: 400;
		color: var(--ink3);
	}
	.week {
		display: flex;
		gap: var(--s-4);
		align-items: flex-start;
		padding: var(--s-3) 0;
		border-top: 1px solid var(--line);
	}
	.week:first-child {
		border-top: 0;
	}
	.date {
		display: grid;
		place-items: center;
		flex: none;
		width: 56px;
		padding: var(--s-1) 0;
		border-radius: var(--r-md);
		background: var(--sf2);
		line-height: 1.1;
	}
	.mon {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.num {
		font-size: 1.375rem;
		font-weight: 700;
	}
	.what {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.calm {
		margin: 0;
	}
	.facts {
		display: grid;
		gap: var(--s-3);
		margin: 0;
	}
	.facts div {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--line);
	}
	.facts div:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.facts dd {
		margin: 0;
		font-weight: 700;
	}
	.guides {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 720px) {
		.guides {
			grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		}
	}
	.guide {
		display: grid;
		gap: var(--s-1);
		min-height: 52px;
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--line);
		border-radius: var(--r-md);
		color: var(--ink);
		text-decoration: none;
		transition:
			border-color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.guide:hover {
		border-color: var(--acc);
		background: var(--sf2);
	}
	@media (prefers-reduced-motion: reduce) {
		.guide {
			transition: none;
		}
	}
</style>
