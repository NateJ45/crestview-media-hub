<script lang="ts">
	import Document from '#lib/components/library/Document.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.doc.title} · Documents · Crestview Media &amp; Worship</title>
</svelte:head>

{#key data.doc.id}
	<Document {data} />
{/key}
