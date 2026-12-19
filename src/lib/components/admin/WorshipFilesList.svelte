<script lang="ts">
	// The worship files as one table over several dates (what /admin/worship was), newest first.
	// Read only on Church overview, for people who read the files and cannot open a service page.
	// For a manager (Switches, "Files on a date with no service") each row also has Move and More,
	// which post to the page's own `file...` actions (server/worship-file-actions.ts). A file opens
	// in a new tab (a PDF) or downloads (a Word file).
	import { serviceName } from '#lib/catalog.js';
	import {
		Button,
		DataTable,
		DetailPanel,
		EmptyState,
		Menu,
		Segmented,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { fileMenu } from '#lib/components/service/file-post.js';
	import MoveFile from '#lib/components/service/MoveFile.svelte';
	import { kindName, type FileTarget } from '#lib/worship.js';
	import { fileDetail, type ListFile } from '#lib/worship-files.js';

	let {
		files,
		manage = false,
		targets = [],
		caption = 'Worship documents'
	}: { files: ListFile[]; manage?: boolean; targets?: FileTarget[]; caption?: string } = $props();

	let view = $state('all');
	const shown = $derived(files.filter((f) => view === 'all' || f.status === 'active'));

	const columns = $derived<Column<ListFile>[]>([
		{ key: 'sunday', label: 'Date', type: 'date', minWidth: '7rem' },
		{ key: 'fileName', label: 'File', type: 'custom', minWidth: '13rem' },
		{
			key: 'service',
			label: 'Service',
			type: 'chip',
			value: (f) => f.serviceTitle || serviceName(f.service),
			tone: (f) => (f.serviceTitle ? 'neutral' : f.service === 'Contemporary' ? 'svcC' : 'svcT')
		},
		{
			key: 'kind',
			label: 'What it is',
			type: 'text',
			minWidth: '9rem',
			value: (f) => kindName(f.kind)
		},
		{
			key: 'detail',
			label: 'Details',
			type: 'text',
			minWidth: '16rem',
			value: (f) => fileDetail(f)
		},
		...(manage ? [{ key: 'acts', label: 'Actions', type: 'actions' } as Column<ListFile>] : [])
	]);

	let moving = $state<ListFile | null>(null);
	let open = $state(false);
	function move(f: ListFile) {
		moving = f;
		open = true;
	}
	const rowmenu = (f: ListFile) => [
		[...(manage ? [{ label: 'Move', onselect: () => move(f) }, ...fileMenu(f)] : [])]
	];
</script>

<div class="stack">
	<Toolbar label="Which files">
		{#snippet start()}
			<Segmented
				name="worship-view-{caption}"
				legend="Which files to show"
				bind:value={view}
				options={[
					{ value: 'all', label: 'All files' },
					{ value: 'active', label: 'Not archived' }
				]}
			/>
		{/snippet}
	</Toolbar>
	<DataTable
		{columns}
		rows={shown}
		rowKey={(f) => f.id}
		{caption}
		rowmenu={manage ? rowmenu : undefined}
	>
		{#snippet cell(f)}
			<a
				href="/worship-team/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
				target={f.ext === 'pdf' ? '_blank' : undefined}
				rel="noopener"
			>
				{f.fileName}
			</a>
		{/snippet}
		{#snippet actions(f)}
			<Button variant="secondary" onclick={() => move(f)}>Move</Button>
			<Menu items={fileMenu(f)} />
		{/snippet}
		{#snippet empty()}
			<EmptyState title="No files to show" icon="book" />
		{/snippet}
	</DataTable>
</div>

{#if manage}
	<DetailPanel bind:open title="Move {moving?.fileName ?? 'file'}">
		{#if moving}
			{#key moving.id}
				<MoveFile file={moving} {targets} ondone={() => (open = false)} />
			{/key}
		{/if}
	</DetailPanel>
{/if}
