<script lang="ts">
	// The full rota, read only: every service from today on with the whole team, by Sunday (cards
	// in a grid that fills the width, a month heading between) or by person (each name with their
	// services). Your own jobs carry "You". Only names, jobs, standby, learning and the service
	// note reach this page (src/lib/full-rota.ts); away dates and contacts never do.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { dayDate, longDate } from '#lib/team.js';
	import { plural } from '#lib/format.js';
	import {
		AutoGrid,
		Badge,
		Card,
		EmptyState,
		JobCell,
		PageHeader,
		SectionHeader,
		Segmented,
		StatusMark
	} from '#lib/components/ui/index.js';
	import type { RotaDay } from '#lib/full-rota.js';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { data }: PageProps = $props();

	// The view lives in the URL (?view=person), so a shared link opens the same one.
	const view = $derived(data.view);
	function setView(v: string) {
		const u = new URL(page.url.href);
		if (v === 'person') u.searchParams.set('view', 'person');
		else u.searchParams.delete('view');
		goto(u.search || u.pathname, { replace: true, reset: false });
	}

	const monthWords = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const month = (key: string) => monthWords.format(new Date(`${key}-01T00:00:00Z`));
	const services = $derived(data.months.reduce((n, m) => n + m.days.length, 0));

	// The jobs of one service day, grouped Traditional, Contemporary, then both services.
	const groups = (d: RotaDay) =>
		['Traditional', 'Contemporary', 'Both services']
			.map((service) => ({ service, jobs: d.jobs.filter((j) => j.service === service) }))
			.filter(
				(g) =>
					g.jobs.length &&
					!g.jobs.every((j) => j.name === '—' || (g.service === 'Both services' && !j.name))
			);
</script>

<svelte:head><title>Full rota · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Full rota"
		lede="Who is on every Sunday from now on. Read only: a coordinator changes it."
	>
		{#snippet actions()}
			<Segmented
				name="rota-view"
				legend="Show the rota"
				value={view}
				onchange={setView}
				options={[
					{ value: 'sunday', label: 'By Sunday' },
					{ value: 'person', label: 'By person' }
				]}
			/>
		{/snippet}
	</PageHeader>

	{#if services === 0}
		<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
			The rota comes from the Sheet. Check back after the next update.
		</EmptyState>
	{:else if view === 'person'}
		<p class="fine">{plural(data.people.length, 'person', 'people')} on the rota from now on.</p>
		<AutoGrid min="17rem" label="Everyone's Sundays">
			{#each data.people as p (p.name)}
				<Card title={p.name} figure={plural(p.days.length, 'service')} level={2}>
					{#snippet action()}{#if p.mine}<StatusMark tone="neutral">You</StatusMark>{/if}{/snippet}
					<ul class="pa-list">
						{#each p.days as d (d.id)}
							<li>
								<strong>{longDate(d.date)}{d.note ? `, ${d.note}` : ''}</strong>
								<span class="fine">{d.jobs.join(', ')}</span>
							</li>
						{/each}
					</ul>
				</Card>
			{/each}
		</AutoGrid>
	{:else}
		{#each data.months as m (m.key)}
			<SectionHeader title={month(m.key)} />
			<AutoGrid min="17rem" label={month(m.key)}>
				{#each m.days as d (d.id)}
					<Card title={dayDate(d.date)} level={3}>
						{#snippet action()}
							<span class="cluster">
								{#if d.mine}<StatusMark tone="neutral">You're on</StatusMark>{/if}
								{#if d.special}<Badge tone="info">Special</Badge>{/if}
								{#if d.open}<Badge tone="warn">{d.open} needed</Badge>{/if}
							</span>
						{/snippet}
						{#if d.note}<p class="fine">{d.note}</p>{/if}
						{#each groups(d) as g (g.service)}
							<h4 class="fine">{g.service}</h4>
							<ul class="pa-list">
								{#each g.jobs as j (j.key)}
									{#if j.name !== '—' && !(g.service === 'Both services' && !j.name)}
										<li>
											<JobCell job={j.tone as Job} name={j.job} />
											<span>
												{#if j.mine}<strong>
														{j.name} (you)
													</strong>{:else if j.name}{j.name}{:else}<Badge tone="warn">
														Needed
													</Badge>{/if}
											</span>
										</li>
									{/if}
								{/each}
							</ul>
						{/each}
						{#if d.standby || d.learning}
							<p class="cluster fine">
								{#if d.standby}<span>Standby: <strong>{d.standby}</strong></span>{/if}
								{#if d.learning}<span>Learning: <strong>{d.learning}</strong></span>{/if}
							</p>
						{/if}
					</Card>
				{/each}
			</AutoGrid>
		{/each}
	{/if}
</div>
