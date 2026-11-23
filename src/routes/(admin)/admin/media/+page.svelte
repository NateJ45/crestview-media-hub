<script lang="ts">
	// The media library as the picture variant of the list template: search, a filter by
	// release, a grid of tiles with a worded release chip, and "Add a picture" (MediaUpload in
	// a sheet). A picture opens its own page. Search and filter ask the server (the address).
	import { goto } from '$app/navigation';
	import { Badge, Button, EmptyState, Sheet } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import PictureGrid from '#lib/components/content/PictureGrid.svelte';
	import { fmtAgo } from '../format.js';
	import MediaUpload from './MediaUpload.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTERS = [
		{ value: 'all', label: 'All' },
		{ value: 'ready', label: 'Ready for public pages' },
		{ value: 'needs-release', label: 'Needs a release' },
		{ value: 'archived', label: 'Archived' }
	];

	let q = $state('');
	$effect.pre(() => {
		q = data.q;
	});
	let view = $state('all');
	$effect.pre(() => {
		view = data.filter;
	});
	let adding = $state(false);

	const go = (show: string, query = q) => {
		const p = new URLSearchParams();
		if (show !== 'all') p.set('show', show);
		if (query.trim()) p.set('q', query.trim());
		goto(`/admin/media${p.size ? `?${p}` : ''}`, { replaceState: true });
	};

	const tiles = $derived(
		data.items.map((m) => ({ ...m, href: `/admin/media/${m.id}`, image: m.image }))
	);
	const byId = $derived(new Map(data.items.map((m) => [m.id, m])));
	const status = $derived(
		`${data.items.length} ${data.items.length === 1 ? 'picture' : 'pictures'}${data.q ? ` matching "${data.q}"` : ''}`
	);
</script>

<ContentList
	{status}
	searchLabel="Search descriptions and captions"
	searchHint="Words in a description"
	bind:query={q}
	onsearch={() => go(data.filter)}
	views={FILTERS}
	bind:view
	onview={(v) => go(v)}
	viewLegend="Which pictures"
>
	{#snippet primary()}
		<Button icon="plus" onclick={() => (adding = true)}>Add a picture</Button>
	{/snippet}
	{#snippet grid()}
		{#if tiles.length}
			<PictureGrid items={tiles}>
				{#snippet chip(t)}
					{@const m = byId.get(t.id)!}
					{#if m.archived}
						<Badge>Archived</Badge>
					{:else if m.ready}
						<Badge tone="ok">Release on file</Badge>
					{:else}
						<Badge tone="warn">Needs a release</Badge>
					{/if}
				{/snippet}
				{#snippet facts(t)}
					{@const m = byId.get(t.id)!}
					<span>{m.usedOn.length ? `Used on: ${m.usedOn.join(', ')}` : 'Not used yet'}</span>
					<span>Changed {fmtAgo(m.updatedAt)} by {m.updatedBy}</span>
				{/snippet}
			</PictureGrid>
		{:else}
			<EmptyState title={data.q ? 'No pictures match that search' : 'No pictures here yet'}>
				{data.q ? 'Try fewer words, or show all pictures.' : 'Add a picture to start the library.'}
			</EmptyState>
		{/if}
	{/snippet}
</ContentList>

<Sheet bind:open={adding} title="Add a picture" side="right">
	<MediaUpload onDone={() => (adding = false)} />
</Sheet>
