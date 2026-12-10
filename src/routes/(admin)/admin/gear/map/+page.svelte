<script lang="ts">
	// The leaders' list of booth maps. A row leads with the map's own name (two maps of one room
	// would otherwise read the same), then the room, what kind of map it is and how much is on it.
	import MapArchiveButton from '#lib/components/gear/MapArchiveButton.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { mapEditHref } from '#lib/gear-map.js';
	import { spotEditHref } from '#lib/shot-spots.js';
	import BlankPanel from '#lib/components/gear/BlankPanel.svelte';
	import NewMapForm from '#lib/components/gear/NewMapForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Booth maps · Gear · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="adm-col">
	<PageHeader
		title="Booth maps"
		back={{ href: '/admin/gear', label: 'Gear' }}
		lede="One map for each room: the boxes and the cables between them. The team sees them under Gear, Map."
		primary={{ label: 'New map', icon: 'plus', href: '#new-map' }}
	/>
	{#if form && 'message' in form}<Notice>{form.message}</Notice>{/if}

	<div id="new-map"><NewMapForm rooms={data.rooms} maps={data.maps} /></div>

	{#if data.maps.length}
		<Card title="Maps" figure={data.maps.length} pad="flush">
			<ul class="ui-list">
				{#each data.maps as m (m.id)}
					<ListRow
						title={m.name || m.room}
						facts={[
							m.name ? m.room : null,
							m.kind === 'shots' ? 'Shot spots' : 'Signal map',
							m.kind === 'shots'
								? `${m.boxes} ${m.boxes === 1 ? 'spot' : 'spots'}`
								: `${m.boxes} ${m.boxes === 1 ? 'box' : 'boxes'}`
						]}
						href={m.kind === 'shots' ? spotEditHref(m.id) : mapEditHref(m.id)}
					>
						{#snippet trailing()}
							<MapArchiveButton id={m.id} action="archive" label="Archive" />
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{:else}
		<BlankPanel>
			<EmptyState kind="first" title="No booth map yet" icon="layers">
				Draw one for each room, then the team can follow a signal from the desk to the stream.
				{#snippet action()}
					<Button href="/admin/gear/map/new" icon="plus">New map</Button>
				{/snippet}
			</EmptyState>
		</BlankPanel>
	{/if}

	{#if data.archived.length}
		<Card title="Archived" figure={data.archived.length} pad="flush">
			<ul class="ui-list">
				{#each data.archived as m (m.id)}
					<ListRow title={m.name || m.room} facts={[m.name ? m.room : null]}>
						{#snippet trailing()}
							<MapArchiveButton id={m.id} action="unarchive" label="Bring back" />
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}
</div>
