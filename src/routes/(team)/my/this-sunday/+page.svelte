<script lang="ts">
	// This Sunday: the team for each service, one row a job (initial, name, job in words),
	// then who is learning or standing by and the worship documents. One column.
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import StationPanel from '#lib/components/console/StationPanel.svelte';
	import StationGrid from '#lib/components/console/StationGrid.svelte';
	import RunTimeline from '#lib/components/console/RunTimeline.svelte';
	import {
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		JobCell,
		ListRow,
		PageAside,
		PageHeader,
		Ring,
		SegMeter
	} from '#lib/components/ui/index.js';
	import { ARRIVE_MINUTES } from '#lib/arrival.js';
	import {
		callTime,
		changedStations,
		stationState,
		stationSummary,
		type StationState
	} from '#lib/console.js';
	import { checklistRing } from '#lib/page-aside.js';
	import { vtName } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(data.team);
	const serving = $derived(t.people.length);
	const groups = $derived(t.rows.flatMap((r) => r.groups));
	const gaps = $derived(groups.reduce((n, g) => n + g.members.filter((m) => m.needed).length, 0));

	// Your part: the jobs you are on, who is on beside you, how far the checklist is.
	const mine = $derived(groups.filter((g) => g.members.some((m) => m.you)));
	const beside = $derived(
		mine.flatMap((g) => g.members.filter((m) => !m.you && !m.needed).map((m) => ({ ...m, g })))
	);
	const ring = $derived(checklistRing(data.ready));
	const checklistHref = $derived(
		data.mineId ? `/my/checklist?id=${encodeURIComponent(data.mineId)}` : '/my/checklist'
	);

	// The run of service: yours if you serve (your job's call time), else the first service's.
	const runFor = $derived.by(() => {
		if (!t.date) return null;
		const g = mine[0] ?? groups.find((x) => x.time);
		if (!g?.time) return null;
		const m = g.members.find((x) => x.you);
		const arrive = m ? (ARRIVE_MINUTES[m.role as keyof typeof ARRIVE_MINUTES] ?? 45) : 60;
		return {
			isoDate: t.date.slice(0, 10),
			time: g.time,
			arrive,
			tone: m?.tone ?? ('sky' as const)
		};
	});

	// A station lamp that changes because the rota did (a person put in, a confirmation, a gap
	// closed by the Sheet) glows once. The first load never glows.
	const keyOf = (rowId: string, g: string, role: string) => rowId + '|' + g + '|' + role;
	const states = $derived(
		new Map<string, StationState>(
			t.rows.flatMap((r) =>
				r.groups.flatMap((g) =>
					g.members.map((m) => [keyOf(r.id, g.title, m.role), stationState(m)] as const)
				)
			)
		)
	);
	let seen: ReadonlyMap<string, StationState> | null = null;
	let lit = $state<string[]>([]);
	$effect(() => {
		const now = states;
		if (seen) {
			const changed = changedStations(seen, now);
			if (changed.length) {
				lit = changed;
				setTimeout(() => (lit = []), 900);
			}
		}
		seen = now;
	});

	const label = (name: string) => (name === data.rota ? `You (${name})` : name);
	const time = (v: string | null) => (v ? withAmPm(v) : 'Time in the note');
	const status = $derived(
		t.date
			? [
					longDate(t.date),
					serving ? `${serving} ${serving === 1 ? 'person' : 'people'} serving` : '',
					gaps ? `${gaps} ${gaps === 1 ? 'job' : 'jobs'} still needed` : ''
				]
					.filter(Boolean)
					.join(', ')
			: undefined
	);
</script>

<svelte:head><title>This Sunday · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageAside label="Your part of this Sunday">
		<div style:view-transition-name={t.date ? vtName('sunday', t.date) : undefined}>
			<PageHeader
				title={t.date ? "This Sunday's team" : 'No services coming up'}
				lede={t.date ? undefined : 'The rota has nothing in the next few weeks.'}
				back={{ href: '/my', label: 'My Sundays' }}
				{status}
			>
				{#snippet actions()}
					<!-- Beside the page these two are in the aside: not twice. -->
					{#if t.date}
						<span class="pa-folded-only pa-contents">
							<Button variant="secondary" href={checklistHref} icon="check">My checklist</Button>
							<Button variant="secondary" href="/my/this-sunday/order" icon="list">
								{data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
							</Button>
						</span>
					{/if}
				{/snippet}
			</PageHeader>
		</div>

		{#if !t.date}
			<Card pad="lg" label="No services">
				<EmptyState title="Nothing on the rota yet" icon="calendar">
					When the coordinators add the next Sundays, the team shows here.
					{#snippet action()}
						<Button variant="secondary" href="/my">Back to My Sundays</Button>
					{/snippet}
				</EmptyState>
			</Card>
		{:else}
			<div class="stack">
				{#if runFor}
					<Card
						title={mine.length ? 'Your run' : 'Run of service'}
						figure="Arrive by {withAmPm(callTime(runFor))}"
						pad="md"
						label="Run of service for this Sunday"
					>
						<RunTimeline run={runFor} tone={runFor.tone} />
					</Card>
				{/if}
				{#each t.rows as row (row.id)}
					{#each row.groups as g (g.title)}
						{@const sum = stationSummary(g.members)}
						<Card
							title={row.special && t.rows.length > 1 ? row.note || g.title : g.title}
							figure="{time(g.time)}, {g.room}"
							pad="md"
						>
							<StationGrid>
								{#snippet rail()}
									{#if sum.filled > 0}
										<SegMeter
											thin
											value={sum.confirmed}
											max={sum.filled}
											label="Said I'll be there"
											unit="confirmed"
										/>
									{/if}
								{/snippet}
								{#each g.members as m, i (m.role)}
									<StationPanel
										role={m.role}
										tone={m.tone}
										name={m.name}
										needed={m.needed}
										confirmed={m.confirmed}
										you={m.you}
										gauge={m.you ? ring : null}
										href={checklistHref}
										n={i}
										lit={lit.includes(keyOf(row.id, g.title, m.role))}
									/>
								{/each}
							</StationGrid>
						</Card>
					{/each}
				{/each}
			</div>
		{/if}

		{#snippet aside()}
			{#if t.date}
				{#if mine.length}
					<Card title="Your part" pad="md" class="pa-beside-only">
						<ul class="pa-list">
							{#each mine as g (g.title)}
								{#each g.members.filter((m) => m.you) as m (m.role)}
									<li>
										<JobCell job={m.tone} name={m.role} />
										<span class="pa-sub">{g.title}, {time(g.time)}, {g.room}</span>
									</li>
								{/each}
							{/each}
						</ul>
						{#if ring}
							<div class="pa-row pa-rule">
								<Ring
									value={ring.value}
									max={ring.max}
									label="Checklist steps ticked for this Sunday"
									unit="steps ticked"
									size={84}
								/>
								<p class="pa-words">
									<strong>
										{ring.value === ring.max ? 'Checklist done' : 'Your checklist'}
									</strong>
									<span>{ring.value} of {ring.max} steps ticked</span>
								</p>
							</div>
						{/if}
						{#if beside.length}
							<p class="pa-with">With you</p>
							<ul class="pa-list">
								{#each beside as m (m.role + m.g.title)}
									<li class="pa-who">
										<Avatar name={m.name} size={32} />
										<span>{m.name}</span>
										<span class="pa-sub">{m.role}</span>
									</li>
								{/each}
							</ul>
						{/if}
					</Card>
					<Card title="For this Sunday" pad="md" class="pa-beside-only">
						<div class="pa-acts">
							<Button variant="secondary" full icon="check" href={checklistHref}>
								My checklist
							</Button>
							<Button variant="secondary" full icon="list" href="/my/this-sunday/order">
								{data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
							</Button>
							{#if data.mineId}
								<Button
									variant="quiet"
									full
									href="/my/cant-make-it?id={encodeURIComponent(data.mineId)}"
								>
									I can't make it
								</Button>
							{/if}
						</div>
					</Card>
				{:else}
					<Card title="For this Sunday" pad="md" class="pa-beside-only">
						<div class="pa-acts">
							<Button variant="secondary" full icon="list" href="/my/this-sunday/order">
								{data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
							</Button>
						</div>
					</Card>
				{/if}

				{#each t.rows as row (row.id)}
					{#if row.learning || row.standby || row.away.length}
						<Card title="Also this week" pad="flush">
							<ul class="ui-list">
								{#if row.learning}
									<ListRow title={label(row.learning)} meta="Learning alongside the team">
										{#snippet leading()}<Avatar name={row.learning} size={40} />{/snippet}
										{#snippet trailing()}<Badge tone="info">Learning</Badge>{/snippet}
									</ListRow>
								{/if}
								{#if row.standby}
									<ListRow title={label(row.standby)} meta="Ready to step in">
										{#snippet leading()}<Avatar name={row.standby} size={40} />{/snippet}
										{#snippet trailing()}<Badge>On standby</Badge>{/snippet}
									</ListRow>
								{/if}
								{#if row.away.length}
									<ListRow title="Away this week" meta={row.away.join(', ')} />
								{/if}
							</ul>
						</Card>
					{/if}
				{/each}

				{#if data.worship}
					<WorshipDocs week={data.worship} orderHref="/my/this-sunday/order" />
				{/if}

				<p class="foot">
					Someone can't come? The coordinators sort it out, and you'll get an email if anything
					changes for you.
				</p>
			{/if}
		{/snippet}
	</PageAside>
</div>

<style>
	.foot {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
