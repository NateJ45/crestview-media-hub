<script lang="ts">
	// The booth maps: one per room. With one map this page is never seen (it goes straight to it).
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { mapHref } from '#lib/gear-map.js';
	import BlankPanel from '#lib/components/gear/BlankPanel.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Booth map · Gear · Crestview Media &amp; Worship</title></svelte:head>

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
		<BlankPanel>
			<EmptyState kind={data.canEdit ? 'first' : 'nobody'} title="No booth map yet" icon="layers">
				{data.canEdit
					? 'Draw one map for each room, then the team can follow a signal from the desk to the stream.'
					: 'A leader will draw one for each room. The Gear list works in the meantime.'}
				{#snippet action()}
					{#if data.canEdit}
						<Button href="/admin/gear/map/new" icon="plus">New map</Button>
					{:else}
						<Button href="/my/gear" variant="secondary">Open the Gear list</Button>
					{/if}
				{/snippet}
			</EmptyState>
		</BlankPanel>
	{/if}
</div>
