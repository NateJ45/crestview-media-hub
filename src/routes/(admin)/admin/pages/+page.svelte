<script lang="ts">
	// Public pages as a list template: one row per page with where it stands (published, draft
	// changes, planned) and who changed it last, each opening its editor. "Copy today's words
	// in" is the page's action, shown while a page is missing or still holds older words.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let copying = $state(false);
	let flash = $state<{ text: string; bad: boolean } | null>(null);

	// The result is handled here rather than with update(): the button goes away once every
	// page is in, and it must never stay on "Copying them in...".
	const copyIn: SubmitFunction = () => {
		copying = true;
		flash = null;
		return async ({ result }) => {
			try {
				if (result.type === 'success' || result.type === 'failure') {
					const d = result.data as { message?: string } | undefined;
					flash = { text: d?.message ?? 'Done.', bad: result.type === 'failure' };
				} else if (result.type === 'error') {
					flash = { text: 'That did not work. Reload the page and try again.', bad: true };
				}
				await invalidateAll();
			} finally {
				copying = false;
			}
		};
	};

	const statusWords = {
		missing: { label: 'Not copied in yet', tone: 'neutral' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		published: { label: 'Published', tone: 'ok' },
		changes: { label: 'Draft changes not live yet', tone: 'warn' },
		archived: { label: 'Archived', tone: 'neutral' }
	} as const;
	type Row = (typeof data.pages)[number];
	const word = (p: Row) =>
		statusWords[p.status === 'published' && p.hasChanges ? 'changes' : p.status];
	// Each row shows only what differs between pages: its state, a planned publish and the last
	// edit. A column nobody has anything in is left out, and "built into the hub" is said once
	// in the status line, never in every row.
	const anyPlanned = $derived(data.pages.some((p) => p.scheduledWhen));
	const anyEdited = $derived(data.pages.some((p) => p.editedBy && p.editedAt));
	const columns: Column<Row>[] = $derived([
		{ key: 'label', label: 'Page' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (p) => word(p).label,
			tone: (p) => word(p).tone
		},
		...(anyPlanned
			? [
					{
						key: 'planned',
						label: 'Planned',
						value: (p: Row) => (p.scheduledWhen ? `For ${p.scheduledWhen}` : '')
					}
				]
			: []),
		...(anyEdited
			? [
					{
						key: 'edited',
						label: 'Last edited',
						value: (p: Row) =>
							p.editedBy && p.editedAt ? `${p.editedBy}, ${fmtAgo(p.editedAt)}` : ''
					}
				]
			: [])
	]);
	const status = $derived(
		data.canSeed || !data.allHere
			? `${data.pages.length} public pages. Visitors see the words built into the hub until someone publishes a page; copying today's words in never overwrites a page a person has edited.${data.homeNeedsAdmin ? ' Only an admin can copy in the home page.' : ''}`
			: `${data.pages.length} public pages.`
	);
</script>

<ContentList
	{status}
	rows={data.pages}
	{columns}
	rowKey={(p) => p.slug}
	caption="The public pages"
	href={(p) => `/admin/pages/${p.slug}`}
	searchLabel="Search pages"
	searchHint="Page name"
	searchText={(p) => p.label}
>
	{#snippet primary()}
		{#if data.canSeed}
			<form method="POST" action="?/seed" use:enhance={copyIn}>
				<Button type="submit" disabled={copying}>
					{copying ? 'Copying them in...' : "Copy today's words in"}
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet before()}
		{#if flash}<Notice bad={flash.bad}>{flash.text}</Notice>{/if}
	{/snippet}
</ContentList>
