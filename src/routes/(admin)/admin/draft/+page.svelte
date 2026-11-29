<script lang="ts">
	// Draft rota: the hub's helper suggests who could fill open jobs (nothing is written until a
	// suggestion is accepted); under it the Sheet's Draft Rota tab, read only.
	import { plural } from '#lib/format.js';
	import { SERVICE_SLOT_KEYS } from '#lib/rota-types.js';
	import { SLOT_INFO, shown } from '#lib/admin-info.js';
	import { Badge, DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import DraftHelper from '#lib/components/admin/DraftHelper.svelte';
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
	status={data.helper
		? `${plural(data.helper.open, 'open job')} in the next ${data.helper.weeks} weeks.`
		: 'Read only.'}
/>

{#if data.helper}
	<DraftHelper helper={data.helper} canEdit={data.canEdit} />
{/if}

<h2 class="sheet-title">The Sheet's own draft</h2>
<p class="sheet-note">
	{data.draft.length
		? `Read only. ${plural(data.draft.length, 'Sunday')}, ${plural(gaps, 'job')} still needed.`
		: 'Read only.'}
</p>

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

<style>
	.sheet-title {
		margin: var(--s-6) 0 var(--s-1);
		font-size: var(--t-lg);
	}
	.sheet-note {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
