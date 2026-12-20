<script lang="ts">
	// Send history for the short emails: when each went out, which email, to how many people,
	// and the subject line used. Previews to the test address are marked. Counts only: no names.
	import { EmptyState, type Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import { fmtStamp } from '../../../../routes/(admin)/admin/format.js';
	import ShowMenu from './ShowMenu.svelte';
	import type { EmailsView } from '#lib/emails-views.js';
	import type { HistoryData } from './types.js';

	let { data }: { data: HistoryData } = $props();

	type Row = (typeof data.history.rows)[number];
	const columns: Column<Row>[] = [
		{ key: 'at', label: 'When', value: (r) => fmtStamp(r.at) },
		{ key: 'label', label: 'Email' },
		{
			key: 'test',
			label: 'Kind',
			type: 'chip',
			value: (r) => (r.purpose === 'preview' ? 'Test to Nathan only' : 'Sent')
		},
		{
			key: 'people',
			label: 'People',
			value: (r) => (r.built !== r.people ? `${r.built} of ${r.people}` : String(r.built))
		},
		{ key: 'subject', label: 'Subject line' }
	];
	const views = $derived(data.views as readonly EmailsView[]);
</script>

<ContentList
	title="Send history"
	status="{data.history.sent} sent so far. Each time the short emails go out, a line appears here."
	{columns}
	rows={data.history.rows}
	rowKey={(r) => r.id}
	caption="Sent so far"
>
	{#snippet start()}
		<ShowMenu view="history" {views} />
	{/snippet}
	{#snippet empty()}
		<EmptyState title="Nothing has been sent yet" icon="mail">
			Each time the hub sends the Friday reminder, a line appears here.
		</EmptyState>
	{/snippet}
</ContentList>
