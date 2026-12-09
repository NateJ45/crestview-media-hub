<script lang="ts">
	// The AV crew for the next few service days: first name and job, per service.
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Band · AV crew · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="The booth crew for the next few Sundays, by first name." />
	<BandTabs />
	{#if data.days.length === 0}
		<EmptyState title="No Sundays on the rota yet" icon="calendar">
			The AV rota shows here once it has Sundays.
		</EmptyState>
	{/if}
	{#each data.days as d (d.date)}
		{#each d.services as sv (sv.title)}
			<Card title={`${d.date ? fmtDay(d.date) : ''}, ${sv.title}`}>
				{#if sv.time || sv.room}
					<p class="band-note">{[sv.time, sv.room].filter(Boolean).join(' · ')}</p>
				{/if}
				<ul class="band-split">
					{#each sv.members as m, i (m.role + i)}
						<li>
							<span class="band-dim">{m.role}</span>
							<span>{m.needed ? 'Needed' : m.first}</span>
						</li>
					{/each}
				</ul>
			</Card>
		{/each}
	{/each}
</BandPage>
