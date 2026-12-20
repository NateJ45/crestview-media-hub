<script lang="ts">
	// The booth maps: one per room. With one map this page is never seen (it goes straight to it).
	import BoothMapsManage from '#lib/components/gear/BoothMapsManage.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { mapHref } from '#lib/gear-map.js';
	import BlankPanel from '#lib/components/gear/BlankPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// What the leaders' list needs back from an action: a message, or the New plan form's problems.
	const answer = $derived(
		form && ('message' in form || 'problems' in form)
			? {
					message: 'message' in form ? String(form.message) : undefined,
					problems: 'problems' in form ? (form.problems as Record<string, string>) : undefined
				}
			: null
	);
</script>

<svelte:head><title>Booth map · Gear · Crestview Media &amp; Worship</title></svelte:head>

{#if data.manage}
	<BoothMapsManage manage={data.manage} form={answer} />
{:else}
	<div class="page-wrap page-col">
		<PageHeader title="Gear" />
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
				<EmptyState
					art="map"
					kind={data.canEdit ? 'first' : 'nobody'}
					title="No booth map yet"
					icon="layers"
				>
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
{/if}
