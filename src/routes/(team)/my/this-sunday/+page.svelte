<script lang="ts">
	// This Sunday: the team for each service, one row a job (initial, name, job in words),
	// then who is learning or standing by and the worship documents. One column.
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import {
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		JobCell,
		ListRow,
		PageHeader,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { vtName } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(data.team);
	const serving = $derived(t.people.length);
	const groups = $derived(t.rows.flatMap((r) => r.groups));
	const gaps = $derived(groups.reduce((n, g) => n + g.members.filter((m) => m.needed).length, 0));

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
	<div style:view-transition-name={t.date ? vtName('sunday', t.date) : undefined}>
		<PageHeader
			title={t.date ? "This Sunday's team" : 'No services coming up'}
			lede={t.date ? undefined : 'The rota has nothing in the next few weeks.'}
			back={{ href: '/my', label: 'My Sundays' }}
			{status}
		>
			{#snippet actions()}
				{#if t.date}
					<Button variant="secondary" href="/my/this-sunday/order" icon="list">
						{data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
					</Button>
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
		<div class="col-rail">
			<div class="stack">
				{#each t.rows as row (row.id)}
					{#each row.groups as g (g.title)}
						<Card
							title={row.special && t.rows.length > 1 ? row.note || g.title : g.title}
							figure="{time(g.time)}, {g.room}"
							pad="flush"
						>
							<ul class="ui-list">
								{#each g.members as m (m.role)}
									<ListRow title={m.needed ? 'Someone needed' : label(m.name)} current={m.you}>
										{#snippet leading()}
											<Avatar name={m.needed ? '?' : m.name} size={40} />
										{/snippet}
										{#snippet trailing()}
											{#if m.confirmed}<StatusMark>Confirmed</StatusMark>{/if}
											{#if m.needed}<Badge tone="warn">Needed</Badge>{/if}
											<JobCell job={m.tone} name={m.role} />
										{/snippet}
									</ListRow>
								{/each}
							</ul>
						</Card>
					{/each}
				{/each}
			</div>
			<div class="rail">
				<Card title="For this Sunday" pad="flush">
					<ul class="ui-list">
						<ListRow
							title={data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
							meta="What each job does at each point"
							href="/my/this-sunday/order"
						/>
						<ListRow title="My Sundays" meta="Your own time and checklist" href="/my" />
					</ul>
				</Card>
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
			</div>
		</div>
	{/if}
</div>

<style>
	.foot {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
