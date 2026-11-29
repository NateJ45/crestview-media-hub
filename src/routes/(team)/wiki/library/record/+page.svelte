<script lang="ts">
	// The paperless record: what happened to a room or one piece of gear, newest first.
	import { goto } from '$app/navigation';
	import FilterChip from '#lib/components/library/FilterChip.svelte';
	import { Card, EmptyState, Field, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const subject = $derived(data.item?.name ?? data.room);
	const options = $derived([
		{ value: '', label: 'One piece of gear...' },
		...data.gear.map((g) => ({ value: g.id, label: g.room ? `${g.name} (${g.room})` : g.name }))
	]);
	let picked = $state('');
	$effect(() => {
		picked = data.item?.id ?? '';
	});
</script>

<svelte:head><title>Record of changes · Crestview Media Team</title></svelte:head>

<PageHeader
	title="Record of changes"
	lede="Documents, notes and faults about {subject}, newest first."
	back={{ href: '/wiki/library', label: 'All documents' }}
	sem="record-of-changes"
/>

<div class="pick">
	<div class="rooms" role="group" aria-label="Room">
		{#each data.rooms as r (r)}
			<FilterChip
				label={r}
				href="/wiki/library/record?room={encodeURIComponent(r)}"
				selected={!data.item && data.room === r}
			/>
		{/each}
	</div>
	<div class="gear">
		<Field
			type="select"
			id="record-gear"
			label="Or one piece of gear"
			{options}
			bind:value={picked}
			onchange={() => picked && goto(`/wiki/library/record?gear=${picked}`)}
		/>
	</div>
</div>

<Card title={subject} figure={data.entries.length} pad={data.entries.length ? 'flush' : 'md'}>
	{#if data.entries.length}
		<ul class="ui-list">
			{#each data.entries as e (e.key)}
				<ListRow title={e.title} meta="{e.when} · {e.meta}" href={e.href} sem={e.sem} />
			{/each}
		</ul>
	{:else}
		<EmptyState title="Nothing recorded yet" icon="history">
			Documents, notes and fault reports about it will show here.
		</EmptyState>
	{/if}
</Card>

<style>
	.pick {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-3) var(--s-6);
		margin-bottom: var(--gutter);
	}
	.rooms {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.gear {
		flex: 0 1 22rem;
		min-width: min(100%, 16rem);
	}
</style>
