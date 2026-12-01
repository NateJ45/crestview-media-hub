<script lang="ts">
	// Draft rota: the hub's helper suggests who could fill open jobs (nothing is written until a
	// suggestion is accepted); under it the Sheet's Draft Rota tab, read only.
	import { plural } from '#lib/format.js';
	import { NOT_NEEDED, SERVICE_SLOT_KEYS } from '#lib/rota-types.js';
	import { SLOT_INFO, shown } from '#lib/admin-info.js';
	import { Badge, DataTable, EmptyState, SectionHeader } from '#lib/components/ui/index.js';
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
	const neededIn = (s: Row) => SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').length;
	// A phone row per Sunday: the date, one chip (N needed or All filled), the jobs two to a
	// line (Not needed left out), then standby, learning and away when there are any.
	const columns: Column<Row>[] = [
		{
			key: 'date',
			label: 'Sunday',
			type: 'text',
			value: (s) => fmtDay(s.date),
			role: 'primary',
			minWidth: '8.5rem'
		},
		{
			key: 'needed',
			label: 'Still needed',
			type: 'chip',
			role: 'status',
			value: (s) => (neededIn(s) ? `${neededIn(s)} needed` : 'All filled'),
			tone: (s) => (neededIn(s) ? 'warn' : 'ok')
		},
		...SERVICE_SLOT_KEYS.map((k): Column<Row> => ({
			key: k,
			label: `${SLOT_INFO[k].service} ${SLOT_INFO[k].job}`,
			type: 'custom',
			role: 'tile',
			phoneHide: (s) => s.slots[k] === NOT_NEEDED
		})),
		{ key: 'standby', label: 'Standby', type: 'text', role: 'detail' },
		{ key: 'learning', label: 'Learning', type: 'text', role: 'detail' },
		{ key: 'away', label: 'Away', type: 'text', value: (s) => s.away.join(', '), role: 'detail' }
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

<SectionHeader title="The Sheet's own draft" />
<p class="fine">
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
	<DataTable {columns} rows={data.draft} rowKey={(s) => s.id} caption="Draft rota">
		{#snippet cell(s, col)}
			{@const v = s.slots[col.key as (typeof SERVICE_SLOT_KEYS)[number]]}
			{#if v === ''}<Badge tone="warn">Needed</Badge>{:else}{shown(v)}{/if}
		{/snippet}
	</DataTable>
{/if}
