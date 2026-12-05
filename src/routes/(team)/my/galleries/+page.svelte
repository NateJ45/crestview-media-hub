<script lang="ts">
	import GalleriesView from '#lib/components/galleries/GalleriesView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<GalleriesView {data} {form} />
