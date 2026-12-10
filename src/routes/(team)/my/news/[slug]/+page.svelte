<script lang="ts">
	// One Team news post: the reading column is team/NewsPost (DESIGN.md "Team news page").
	import NewsPost from '#lib/components/team/NewsPost.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.post.title} · Team news · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap page-col">
	<NewsPost post={data.post} newer={data.newer} older={data.older} />
</div>
