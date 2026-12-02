<script lang="ts">
	// Built from blocks (src/lib/content/pages/creative.ts; DESIGN.md "Public pages and blocks").
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} image={data.shareImage} />

<PageBlocks blocks={data.meta.blocks} live={data.live} />
