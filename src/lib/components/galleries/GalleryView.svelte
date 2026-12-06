<script lang="ts">
	// A gallery: its note, the pictures in even rows with a lightbox, and "Download all (n)" as the
	// page's one job. Leaders also get Edit, "Share with a link" (the sheet on the edit page) and
	// the download count. A picture that is later held or withdrawn simply stops being in the grid.
	import { Button, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import GalleryGrid from '#lib/components/galleries/GalleryGrid.svelte';

	type Props = { data: import('../../../routes/(team)/my/galleries/[id]/$types.js').PageData };
	let { data }: Props = $props();
	const base = $derived(`/my/galleries/${data.gallery.id}/download`);
	const edit = $derived(`/my/galleries/${data.gallery.id}/edit`);
	const n = $derived(data.pics.length);
	const status = $derived(
		[
			n ? `${n} ${n === 1 ? 'picture' : 'pictures'}` : '',
			data.downloads === null
				? ''
				: `${data.downloads} ${data.downloads === 1 ? 'download' : 'downloads'}`,
			data.gallery.archived ? 'Put away' : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<svelte:head><title>{data.gallery.title}</title></svelte:head>

<div class="page-wrap page-col fill col">
	<PageHeader
		title={data.gallery.title}
		back={{ href: '/my/galleries', label: 'Galleries' }}
		lede={data.gallery.note || undefined}
		status={status || undefined}
		primary={n ? { label: `Download all (${n})`, href: base, icon: 'download' } : undefined}
		menu={data.mayManage
			? [
					{ label: 'Edit this gallery', href: edit, icon: 'edit' },
					{ label: 'Share with a link', href: `${edit}?share=1`, icon: 'link' }
				]
			: undefined}
	/>

	{#if n}
		<GalleryGrid pics={data.pics} downloadBase={base} menu />
	{:else}
		<div class="empty">
			<EmptyState
				title="No pictures in here yet"
				icon="image"
				hue="indigo"
				kind={data.mayManage ? 'first' : 'nobody'}
			>
				{data.mayManage
					? 'Pick pictures from the library. Only ones cleared for use can go in.'
					: 'A leader is still adding them. Look again in a day or two.'}
				{#snippet action()}
					{#if data.mayManage}<Button href={edit} icon="plus">Pick pictures</Button>{/if}
				{/snippet}
			</EmptyState>
		</div>
	{/if}
</div>

<style>
	.col {
		display: flex;
		flex-direction: column;
	}
	.empty {
		flex: 1 1 auto;
		display: grid;
		place-items: center;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		padding: var(--s-8) var(--s-4);
	}
</style>
