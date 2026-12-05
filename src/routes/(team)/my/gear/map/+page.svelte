<script lang="ts">
	// The booth maps: one per room. With one map this page is never seen (it goes straight to it).
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { mapHref } from '#lib/gear-map.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Booth map · Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		lede="A drawn map of each room: the boxes and the cables between them. Follow the line when something stops working."
	/>
	<GearTabs current="/my/gear/map" />
	{#if data.maps.length}
		<Card title="Rooms" figure={data.maps.length} pad="flush">
			<ul class="ui-list">
				{#each data.maps as m (m.id)}
					<ListRow
						title={m.room}
						facts={[m.name, `${m.boxes} ${m.boxes === 1 ? 'box' : 'boxes'}`]}
						href={mapHref(m.id)}
					/>
				{/each}
			</ul>
		</Card>
	{:else}
		<EmptyState title="No booth map yet" icon="layers">
			{data.canEdit
				? 'Leaders draw one map for each room.'
				: 'A leader will draw one for each room. The Gear list works in the meantime.'}
		</EmptyState>
	{/if}
</div>
