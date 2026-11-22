<script lang="ts">
	// Public pages as a list template: one row per page with where it stands (published, draft
	// changes, planned) and who changed it last, each opening its editor. The one-time "Copy
	// today's words in" is the page's action, shown only while a page is still missing.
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
	const columns: Column<Row>[] = [
		{ key: 'label', label: 'Page' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (p) => word(p).label,
			tone: (p) => word(p).tone
		},
		{
			key: 'planned',
			label: 'Planned',
			value: (p) => (p.scheduledWhen ? `Planned for ${p.scheduledWhen}` : '')
		},
		{
			key: 'edited',
			label: 'Last edited',
			value: (p) =>
				p.editedBy && p.editedAt
					? `${p.editedBy}, ${fmtAgo(p.editedAt)}`
					: 'Showing the words built into the hub'
		}
	];
	const status = $derived(
		data.allHere
			? `${data.pages.length} public pages.`
			: 'Until a page is copied in, visitors see the words built into the hub.'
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
		{#if data.canSeed}
			<p class="measure">
				"Copy today's words in" makes a copy of each page as it is today, word for word, and
				publishes it. Visitors see no change. A page that is already here is never touched.
				{#if data.homeNeedsAdmin}The home page can only be copied in by an admin.{/if}
			</p>
		{/if}
		{#if flash}<Notice bad={flash.bad}>{flash.text}</Notice>{/if}
	{/snippet}
</ContentList>
