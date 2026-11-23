<script lang="ts">
	// Churchfront for volunteers: what it is, why it helps, how to join Crestview's account and
	// how to use it alongside our own courses. Our words; links go to Churchfront itself.
	import Seo from '#lib/components/Seo.svelte';
	import ChurchfrontGuide from '#lib/components/courses/ChurchfrontGuide.svelte';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Churchfront" noindex />

<div class="page-wrap page-col">
	<PageHeader
		title="Learning"
		lede="Churchfront is a video training library for church sound, camera and streaming teams. Crestview has an account, and you are invited."
	>
		{#snippet tabs()}
			<Tabs items={[...data.tabs]} current="/my/learn/churchfront" label="Learning" />
		{/snippet}
	</PageHeader>

	<ChurchfrontGuide />
</div>
