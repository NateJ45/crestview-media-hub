<script lang="ts">
	// The band rota: services down the page, each seat with a first name or "Open". Your own seat
	// is marked with a word, not a colour alone.
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import { positionName, serviceWords } from '#lib/components/band/band-format.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Band · Band rota · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="Who is on the band for the next eight Sundays, by first name." />
	<BandTabs />
	{#if data.services.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			The worship leader sets these up. They show here once they do.
		</EmptyState>
	{/if}
	{#each data.services as s (s.key)}
		<Card title={`${fmtDay(s.date)}, ${serviceWords(s.kind, s.name)}`}>
			<ul class="band-split">
				{#each s.seats as x, i (x.positionId + i)}
					<li>
						<span class="band-dim">{positionName(data.positions, x.positionId)}</span>
						<span>
							{x.first || 'Open'}{x.mine ? ' (you)' : ''}
						</span>
					</li>
				{/each}
			</ul>
		</Card>
	{/each}
</BandPage>
