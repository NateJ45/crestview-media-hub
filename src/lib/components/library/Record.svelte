<script lang="ts">
	import { Card, EmptyState, Field, ListRow, PageHeader } from '#lib/components/ui/index.js';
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

	// ONE switcher: the rooms, then each piece of gear (calmer hub, one row of switching).
	const options = $derived([
		...data.rooms.map((r) => ({ value: `room:${r}`, label: r })),
		...data.gear.map((g) => ({
			value: `gear:${g.id}`,
			label: g.room ? `${g.name} (${g.room})` : g.name
		}))
	]);
	let picked = $state('');
	$effect(() => {
		picked = data.item ? `gear:${data.item.id}` : `room:${data.room}`;
	});
	function pick() {
		const [kind, ...rest] = picked.split(':');
		const v = encodeURIComponent(rest.join(':'));
		goto(`/wiki/library/record?${kind}=${v}`);
	}
</script>

<PageHeader
	title="Record of changes"
	back={{ href: '/wiki/library', label: 'All documents' }}
	sem="record-of-changes"
/>

<div class="pick">
	<Field
		type="select"
		id="record-subject"
		label="Show the record for"
		{options}
		bind:value={picked}
		onchange={pick}
	/>
</div>

<Card title="Changes" figure={data.entries.length} pad={data.entries.length ? 'flush' : 'md'}>
	{#if data.entries.length}
		<ul class="ui-list">
			{#each data.entries as e (e.key)}
				<ListRow
					title={e.title}
					meta="{e.when} · {e.meta}"
					metaLines={2}
					href={e.href}
					sem={e.sem}
				/>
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
		max-width: 28rem;
		margin-bottom: var(--gutter);
	}
</style>
