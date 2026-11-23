<script lang="ts">
	// The learning paths, one row per job. A row opens that job's editor.
	import { DataTable } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.paths)[number];
	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	const state = (p: Row) =>
		p.status === 'published'
			? p.hasChanges
				? 'Published, changes not live yet'
				: 'Published'
			: 'Starter path, not published';
	const columns: Column<Row>[] = [
		{ key: 'label', label: 'Job', type: 'job', job: (p) => p.tone as Job },
		{ key: 'title', label: 'Path', type: 'text' },
		{ key: 'steps', label: 'Steps', type: 'number' },
		{
			key: 'status',
			label: 'State',
			type: 'chip',
			value: state,
			tone: (p) => (p.status === 'published' ? (p.hasChanges ? 'warn' : 'ok') : 'neutral')
		},
		{
			key: 'edited',
			label: 'Last edited',
			type: 'text',
			value: (p) => (p.updatedBy && p.updatedAt ? `${p.updatedBy}, ${fmtAgo(p.updatedAt)}` : '')
		}
	];
</script>

<AdminHeader />

<DataTable
	{columns}
	rows={data.paths}
	rowKey={(p) => p.job}
	caption="Learning paths"
	href={(p) => `/admin/paths/${p.job}`}
/>
