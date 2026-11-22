<script lang="ts">
	// The public home, built from blocks (src/lib/content/pages/home.ts; DESIGN.md "Public
	// pages and blocks"). Open roles come live from the rota.
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} image={data.shareImage} />

<PageBlocks blocks={data.meta.blocks} live={{ roles: data.roles ?? [] }} />
