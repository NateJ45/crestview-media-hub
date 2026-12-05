<script lang="ts">
	// A shared gallery for someone outside the hub: the name, the note, a grid with a lightbox and
	// Download all. No navigation into the hub, no account. Public look (the pub tokens).
	import { Button } from '#lib/components/ui/index.js';
	import GalleryGrid from '#lib/components/galleries/GalleryGrid.svelte';

	type Props = { data: import('../../../routes/(public)/gs/[token]/$types.js').PageData };
	let { data }: Props = $props();
	const base = $derived(`/gs/${data.token}/download`);
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="share">
	<header>
		<h1>{data.title}</h1>
		{#if data.note}<p class="note">{data.note}</p>{/if}
		{#if data.pics.length}
			<Button href={base}>Download all ({data.pics.length})</Button>
		{/if}
	</header>
	{#if data.pics.length}
		<GalleryGrid pics={data.pics} downloadBase={base} />
	{:else}
		<p class="note">There are no pictures in this gallery right now.</p>
	{/if}
</main>

<style>
	.share {
		display: grid;
		gap: var(--s-6);
		width: 100%;
		max-width: 72rem;
		margin: 0 auto;
		min-width: 0;
		/* Clear the fixed corners at the top, as the /go pages do. */
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--gutter) var(--s-12);
	}
	header {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
	}
	h1 {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.note {
		margin: 0;
		max-width: 60ch;
		color: var(--ink2);
	}
</style>
