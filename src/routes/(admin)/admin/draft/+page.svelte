<script lang="ts">
	// The Draft Rota tab, read only: nothing here goes on the Schedule until it is applied in the
	// Sheet.
	import { plural } from '#lib/format.js';
	import { SERVICE_SLOT_KEYS } from '#lib/rota-types.js';
	import { SLOT_INFO, shown } from '#lib/admin-info.js';
	import { Badge, DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.draft)[number];

	const gaps = $derived(
		data.draft.reduce((n, s) => n + SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').length, 0)
	);
	const columns: Column<Row>[] = [
		{ key: 'date', label: 'Sunday', type: 'text', value: (s) => fmtDay(s.date) },
		...SERVICE_SLOT_KEYS.map((k): Column<Row> => ({
			key: k,
			label: `${SLOT_INFO[k].service} ${SLOT_INFO[k].job}`,
			type: 'custom'
		})),
		{ key: 'standby', label: 'Standby', type: 'text' },
		{ key: 'learning', label: 'Learning', type: 'text' },
		{ key: 'away', label: 'Away', type: 'text', value: (s) => s.away.join(', ') }
	];
</script>

<AdminHeader
	status={data.draft.length
		? `Read only. ${plural(data.draft.length, 'Sunday')}, ${plural(gaps, 'job')} still needed.`
		: 'Read only.'}
/>

{#if data.draft.length === 0}
	<EmptyState title="The Draft Rota tab is empty" icon="slides">
		Run the draft from the Sheet to fill it. Nothing here goes on the Schedule until it is applied
		in the Sheet.
	</EmptyState>
{:else}
	<div class="adm-grid">
		<DataTable {columns} rows={data.draft} rowKey={(s) => s.id} caption="Draft rota">
			{#snippet cell(s, col)}
				{@const v = s.slots[col.key as (typeof SERVICE_SLOT_KEYS)[number]]}
				{#if v === ''}<Badge tone="warn">Needed</Badge>{:else}{shown(v)}{/if}
			{/snippet}
		</DataTable>
	</div>
{/if}
