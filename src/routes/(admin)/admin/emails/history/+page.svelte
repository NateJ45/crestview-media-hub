<script lang="ts">
	// Send history for the short emails: when each went out, which email, to how many people,
	// and the subject line used. Previews to the test address are marked. Counts only: no names.
	import { DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import { fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Row = (typeof data.rows)[number];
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
</script>

<ContentEditor
	title="Send history"
	back={{ href: '/admin/emails', label: 'All emails' }}
	status="{data.sent} sent so far. Each time the short emails go out, a line appears here."
>
	<DataTable {columns} rows={data.rows} rowKey={(r) => r.id} caption="Sent so far">
		{#snippet empty()}
			<EmptyState title="Nothing has been sent yet" icon="mail">
				The short emails are not switched on, so the Sheet still sends the usual emails. When they
				are switched on, every send is listed here.
			</EmptyState>
		{/snippet}
	</DataTable>
</ContentEditor>
