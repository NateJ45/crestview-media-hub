<script lang="ts">
	import BrandKitView from '#lib/components/brand/BrandKitView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<BrandKitView {data} />
