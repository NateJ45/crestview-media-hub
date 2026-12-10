<script lang="ts">
	// One Worship news post: the reading column every team shares (team/NewsPost).
	import NewsPost from '#lib/components/team/NewsPost.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.post.title} · Worship news · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap page-col">
	<NewsPost
		post={data.post}
		newer={data.newer}
		older={data.older}
		canEdit={data.canEdit}
		base="/worship-team/news"
		listLabel="Worship news"
	/>
</div>
