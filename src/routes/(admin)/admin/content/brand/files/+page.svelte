<script lang="ts">
	import BrandFilesView from '#lib/components/brand/BrandFilesView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<BrandFilesView {data} />
