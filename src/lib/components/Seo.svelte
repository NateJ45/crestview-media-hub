<script lang="ts">
	// One place for a page's title, description, canonical address and share-card tags.
	// The address comes from PUBLIC_ORIGIN (root +layout.server.ts), so a move to a church
	// subdomain changes every tag at once. `noindex` for pages that should not be in search.
	import { page } from '$app/state';

	let {
		title,
		description,
		noindex = false
	}: { title: string; description?: string; noindex?: boolean } = $props();

	const SITE = 'Crestview Media Team';
	const full = $derived(title === SITE ? SITE : `${title} · ${SITE}`);
	const origin = $derived(page.data.origin ?? '');
	// Query strings and trailing slashes do not make a different page.
	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	const url = $derived(origin ? `${origin}${path === '/' ? '/' : path}` : '');
	const image = $derived(origin ? `${origin}/og-image.png` : '');
</script>

<svelte:head>
	<title>{full}</title>
	{#if description}<meta name="description" content={description} />{/if}
	{#if noindex}
		<meta name="robots" content="noindex" />
	{:else if url}
		<link rel="canonical" href={url} />
		<meta property="og:site_name" content={SITE} />
		<meta property="og:type" content="website" />
		<meta property="og:title" content={full} />
		{#if description}<meta property="og:description" content={description} />{/if}
		<meta property="og:url" content={url} />
		<meta property="og:image" content={image} />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content="Crestview Media Team" />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={full} />
		{#if description}<meta name="twitter:description" content={description} />{/if}
		<meta name="twitter:image" content={image} />
	{/if}
</svelte:head>
