<script lang="ts">
	// The public front door, built from blocks (src/lib/content/pages/home.ts; DESIGN.md "Public
	// pages and blocks"): the three teams as equals, then the one form.
	import { onDestroy } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { avHashTo } from '#lib/content/moved.js';
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import { keepAnchor } from '#lib/components/public/keep-anchor.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// A Dock link from another page, or an old address, lands on its section and stays there.
	// An old home address for an AV section (/#jobs, /#sunday...) moved with it to /av on
	// 2026-12-09: a server never sees the hash, so it is forwarded here (moved.ts avHashTo).
	let letGo = () => {};
	afterNavigate(({ to }) => {
		letGo();
		const id = to?.url.hash.slice(1);
		const moved = id && !document.getElementById(id) ? avHashTo(id, to?.url.search) : null;
		if (moved) return void goto(moved, { replaceState: true });
		if (id) letGo = keepAnchor(id);
	});
	onDestroy(() => letGo());
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} image={data.shareImage} />

<PageBlocks blocks={data.meta.blocks} live={data.live} />
