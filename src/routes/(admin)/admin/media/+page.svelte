<script lang="ts">
	// The media library as the picture variant of the list template: search, a filter by
	// release, a grid of tiles with a worded release chip, and "Add a picture or video"
	// (MediaUpload in a sheet). Video tiles show their poster and a preview (PictureGrid). A picture opens its own page. Search and filter ask the server (the address).
	import { goto } from '$app/navigation';
	import { Badge, Button, EmptyState, Sheet } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import PictureGrid from '#lib/components/content/PictureGrid.svelte';
	import { fmtAgo } from '../format.js';
	import MediaUpload from './MediaUpload.svelte';
	import BulkUpload from '#lib/components/content/BulkUpload.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTERS = [
		{ value: 'all', label: 'All' },
		{ value: 'ready', label: 'Ready for public pages' },
		{ value: 'needs-release', label: 'Needs a release' },
		{ value: 'needs-details', label: 'Needs details' },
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
	let bulk = $state(false);

	const go = (show: string, query = q) => {
		const p = new URLSearchParams();
		if (show !== 'all') p.set('show', show);
		if (query.trim()) p.set('q', query.trim());
		goto(`/admin/media${p.size ? `?${p}` : ''}`, { replaceState: true });
	};

	const tiles = $derived(
		data.items.map((m) => ({ ...m, href: `/admin/media/${m.id}`, image: m.image, video: m.video }))
	);
	const length = (s: number | null) =>
		s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
	const byId = $derived(new Map(data.items.map((m) => [m.id, m])));
	const status = $derived(
		`${data.items.length} ${data.items.length === 1 ? 'item' : 'items'}${data.q ? ` matching "${data.q}"` : ''}`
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
		<Button icon="plus" onclick={() => (adding = true)}>Add a picture or video</Button>
		<Button variant="secondary" icon="plus" onclick={() => (bulk = true)}>Add many at once</Button>
	{/snippet}
	{#snippet before()}
		{#if bulk}<BulkUpload onShowDetails={() => go('needs-details')} />{/if}
	{/snippet}
	{#snippet grid()}
		{#if tiles.length}
			<PictureGrid items={tiles}>
				{#snippet chip(t)}
					{@const m = byId.get(t.id)!}
					{#if m.archived}
						<Badge>Archived</Badge>
					{:else if m.held}
						<Badge tone="warn">Held</Badge>
					{:else if m.ready}
						<Badge tone="ok">Release on file</Badge>
					{:else if m.noAlt}
						<Badge tone="warn">Needs details</Badge>
					{:else}
						<Badge tone="warn">Needs a release</Badge>
					{/if}
				{/snippet}
				{#snippet facts(t)}
					{@const m = byId.get(t.id)!}
					{#if m.kind === 'video'}<span>Video, {length(m.duration)}</span>{/if}
					<span>{m.usedOn.length ? `Used on: ${m.usedOn.join(', ')}` : 'Not used yet'}</span>
					<span>Changed {fmtAgo(m.updatedAt)} by {m.updatedBy}</span>
				{/snippet}
			</PictureGrid>
		{:else}
			<EmptyState title={data.q ? 'Nothing matches that search' : 'Nothing here yet'}>
				{data.q
					? 'Try fewer words, or show everything.'
					: 'Add a picture or video to start the library.'}
			</EmptyState>
		{/if}
	{/snippet}
</ContentList>

<Sheet bind:open={adding} title="Add to the library" side="right">
	<MediaUpload posterChoices={data.posterChoices} onDone={() => (adding = false)} />
</Sheet>
