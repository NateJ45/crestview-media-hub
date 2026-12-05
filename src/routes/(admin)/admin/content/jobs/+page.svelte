<script lang="ts">
	// Job wording as a list template: one row per job, with where it stands (built-in words,
	// live, unpublished changes, draft) and who changed it last. The row opens the editor.
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const stateWords = {
		code: { label: 'Built-in words', tone: 'neutral' },
		live: { label: 'Live', tone: 'ok' },
		changes: { label: 'Unpublished changes', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' }
	} as const;

	type Row = (typeof data.jobs)[number];
	// A column nobody has anything in is left out: six dashes say nothing.
	const anyEdited = $derived(data.jobs.some((j) => j.editedBy && j.editedAt));
	const columns: Column<Row>[] = $derived([
		{ key: 'name', label: 'Job', type: 'job', job: (j) => j.key },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (j) => stateWords[j.state].label,
			tone: (j) => stateWords[j.state].tone
		},
		...(anyEdited
			? [
					{
						key: 'edited',
						label: 'Last edited',
						value: (j: Row) =>
							j.editedBy && j.editedAt ? `${j.editedBy}, ${fmtAgo(j.editedAt)}` : ''
					}
				]
			: [])
	]);
</script>

<ContentList
	status="{data.jobs.length} jobs"
	rows={data.jobs}
	{columns}
	rowKey={(j) => j.key}
	caption="Jobs and their public wording"
	href={(j) => `/admin/content/jobs/${j.key}`}
/>
