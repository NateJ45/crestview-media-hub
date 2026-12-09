<script lang="ts">
	// The privacy page: the published words only (the load is a 404 otherwise). Drawn by
	// PrivacyArticle, the same component as the editor's preview (DESIGN.md "Privacy page").
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import PrivacyArticle from '#lib/components/site/PrivacyArticle.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo
	title={data.privacy.title}
	description="What the Crestview Media & Worship hub keeps about you, and why."
/>

<PrivacyArticle
	title={data.privacy.title}
	body={data.privacy.body}
	updatedAt={data.privacy.updatedAt}
>
	{#snippet extra()}
		{#if page.data.canEditPages}<p><EditThis href="/admin/content/privacy" /></p>{/if}
	{/snippet}
</PrivacyArticle>
