<script lang="ts">
	import { Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { spotEditHref, spotMapHref } from '#lib/shot-spots.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const q = $derived(data.forShoot ? `?for=${encodeURIComponent(data.forShoot)}` : '');
</script>

<svelte:head><title>Shot spots · Shoots · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Shot spots"
		lede="Where to stand in each room for photos and video, what works there, and where to keep clear."
		back={{ href: '/my/shoots', label: 'Shoots' }}
		sem="shoots"
		primary={data.canEdit
			? { label: 'Draw a spot map', href: spotEditHref('new'), icon: 'plus' }
			: undefined}
	/>
	{#if data.maps.length}
		<Card title="Rooms" figure={data.maps.length} pad="flush">
			<ul class="ui-list">
				{#each data.maps as m (m.id)}
					<ListRow
						title={m.room}
						facts={[m.name, `${m.boxes} ${m.boxes === 1 ? 'spot' : 'spots'}`]}
						href={spotMapHref(m.id) + q}
					/>
				{/each}
			</ul>
		</Card>
	{:else}
		<EmptyState title="No spot maps yet" icon="camera">
			{data.canEdit
				? 'Draw a room and pin where to stand for photos and video.'
				: 'A leader draws these. Ask on the shoot board in the meantime.'}
		</EmptyState>
	{/if}
</div>
