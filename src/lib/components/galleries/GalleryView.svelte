<script lang="ts">
	// A gallery: its note, a grid with a lightbox and "Download all (n)" as the page's one job.
	// Leaders also get Edit and the download count. A picture that is later held or withdrawn
	// simply stops being in the grid.
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import GalleryGrid from '#lib/components/galleries/GalleryGrid.svelte';

	type Props = { data: import('../../../routes/(team)/my/galleries/[id]/$types.js').PageData };
	let { data }: Props = $props();
	const base = $derived(`/my/galleries/${data.gallery.id}/download`);
</script>

<svelte:head><title>{data.gallery.title}</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={data.gallery.title}
		back={{ href: '/my/galleries', label: 'Galleries' }}
		lede={data.gallery.note || undefined}
		status={data.downloads === null
			? undefined
			: `${data.downloads} ${data.downloads === 1 ? 'download' : 'downloads'}`}
		primary={data.pics.length
			? { label: `Download all (${data.pics.length})`, href: base }
			: undefined}
		menu={data.mayManage
			? [{ label: 'Edit this gallery', href: `/my/galleries/${data.gallery.id}/edit` }]
			: undefined}
	/>

	{#if data.pics.length}
		<Card label="Pictures" pad="md">
			<GalleryGrid pics={data.pics} downloadBase={base} />
		</Card>
	{:else}
		<EmptyState title="No pictures in here yet">
			{data.mayManage ? 'Pick some from the library under Edit.' : 'A leader is still adding them.'}
		</EmptyState>
	{/if}
</div>
