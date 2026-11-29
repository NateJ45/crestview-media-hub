<script lang="ts">
	// The public home, built from blocks (src/lib/content/pages/home.ts; DESIGN.md "Public
	// pages and blocks"). Open roles come live from the rota.
	import { onDestroy } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import { keepAnchor } from '#lib/components/public/keep-anchor.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// A Dock link from another page, or an old address, lands on its section and stays there.
	let letGo = () => {};
	afterNavigate(({ to }) => {
		letGo();
		const id = to?.url.hash.slice(1);
		if (id) letGo = keepAnchor(id);
	});
	onDestroy(() => letGo());
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} image={data.shareImage} />

<PageBlocks blocks={data.meta.blocks} live={{ roles: data.roles ?? [] }} />
