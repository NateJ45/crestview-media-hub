<script lang="ts">
	import {
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		ListRow,
		PageHeader
	} from '#lib/components/ui/index.js';
	// The paperless record: what happened to a room or one piece of gear, newest first.
	import { goto } from '$app/navigation';
	import type { RecordEntry } from '#lib/library-record.js';

	let {
		data
	}: {
		data: {
			rooms: string[];
			room: string;
			item: { id: string; name: string } | null;
			gear: { id: string; name: string; room: string }[];
			entries: RecordEntry[];
		};
	} = $props();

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

<PageHeader
	title="Record of changes"
	lede="Documents, notes and faults about {subject}, newest first."
	back={{ href: '/wiki/library', label: 'All documents' }}
	sem="record-of-changes"
/>

<div class="pick">
	<div class="rooms">
		<ChipRow label="Room">
			{#each data.rooms as r (r)}
				<Chip
					label={r}
					icon="home"
					href="/wiki/library/record?room={encodeURIComponent(r)}"
					selected={!data.item && data.room === r}
				/>
			{/each}
		</ChipRow>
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
		max-width: 100%;
		min-width: 0;
	}
	.gear {
		flex: 0 1 22rem;
		min-width: min(100%, 16rem);
	}
</style>
