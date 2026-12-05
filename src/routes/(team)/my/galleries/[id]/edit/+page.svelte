<script lang="ts">
	import GalleryEditView from '#lib/components/galleries/GalleryEditView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<GalleryEditView {data} {form} />
