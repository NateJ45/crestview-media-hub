<script lang="ts">
	import SharedGalleryView from '#lib/components/galleries/SharedGalleryView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<SharedGalleryView {data} />
