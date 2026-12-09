<script lang="ts">
	// One place for a page's title, description, canonical address and share-card tags.
	// The address comes from PUBLIC_ORIGIN (root +layout.server.ts), so a move to a church
	// subdomain changes every tag at once; the card pictures hold no address. `noindex` keeps a
	// page out of search but it still gets a share card: the card for its place in the hub
	// (src/lib/share-cards.ts), with the place's own words and never the page's (a signed-in
	// title can name a person or a guide). On /sign-in a `next` picks the card of the page the
	// link was for, since chat apps are redirected there. `image` is a public page's own share
	// picture (public-pages.ts resolves it only when the media library says it is ready); without
	// one a public page shows its designed card. DESIGN.md "Share cards".
	import { page } from '$app/state';
	import { shareCardForPage, shareCardForUrl } from '#lib/share-cards.js';
	import { SHARE_FILES } from '#lib/share-cards.files.js';

	let {
		title,
		description,
		noindex = false,
		image: own = null
	}: {
		title: string;
		description?: string;
		noindex?: boolean;
		image?: { src: string; width: number; height: number; alt: string } | null;
	} = $props();

	// The public pages are Crestview Media & Worship (Nathan, 2026-12-09); the signed-in hub keeps
	// its own name until its rename (PR 680).
	const SITE = $derived(
		page.route?.id?.startsWith('/(public)') ? 'Crestview Media & Worship' : 'Crestview Media Team'
	);
	const full = $derived(title === SITE ? SITE : `${title} · ${SITE}`);
	const origin = $derived(page.data.origin ?? '');
	const card = $derived(shareCardForPage(shareCardForUrl(page.url), page.data.libraryPhotos));
	// Query strings and trailing slashes do not make a different page.
	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	const url = $derived(origin ? `${origin}${path === '/' ? '/' : path}` : '');

	// What a pasted link shows. Public pages: their own title and words. Anything else: the
	// place's card words only.
	const shareTitle = $derived(
		noindex ? (card.title === SITE ? SITE : `${card.title} · ${SITE}`) : full
	);
	const shareText = $derived(
		noindex
			? card.signIn
				? `${card.line}. Team members sign in to open it.`
				: `${card.line}.`
			: description
	);
	const shareUrl = $derived(noindex ? '' : url);
	const file = $derived(SHARE_FILES[card.key] ?? SHARE_FILES.home);
	const usesOwn = $derived(!noindex && own !== null);
	const image = $derived(origin ? `${origin}${usesOwn ? own!.src : file}` : '');
	const imageType = $derived(
		usesOwn ? null : file.split('?')[0].endsWith('.jpg') ? 'image/jpeg' : 'image/png'
	);
	const imageW = $derived(usesOwn ? String(own!.width) : '1200');
	const imageH = $derived(usesOwn ? String(own!.height) : '630');
	const imageAlt = $derived(usesOwn ? own!.alt : card.alt);
</script>

<svelte:head>
	<title>{full}</title>
	{#if description}<meta name="description" content={description} />{/if}
	{#if noindex}
		<meta name="robots" content="noindex" />
	{:else if url}
		<link rel="canonical" href={url} />
	{/if}
	{#if image}
		<meta property="og:site_name" content={SITE} />
		<meta property="og:type" content="website" />
		<meta property="og:title" content={shareTitle} />
		{#if shareText}<meta property="og:description" content={shareText} />{/if}
		{#if shareUrl}<meta property="og:url" content={shareUrl} />{/if}
		<meta property="og:image" content={image} />
		{#if imageType}<meta property="og:image:type" content={imageType} />{/if}
		<meta property="og:image:width" content={imageW} />
		<meta property="og:image:height" content={imageH} />
		<meta property="og:image:alt" content={imageAlt} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={shareTitle} />
		{#if shareText}<meta name="twitter:description" content={shareText} />{/if}
		<meta name="twitter:image" content={image} />
		<meta name="twitter:image:alt" content={imageAlt} />
	{/if}
</svelte:head>
