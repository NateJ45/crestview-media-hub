<script lang="ts">
	// The saved working copy of a public page, drawn the way visitors would see it, under a
	// slim bar that says it is not live. Never indexed (Seo noindex and the x-robots-tag).
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import PreviewBar from '#lib/components/content/PreviewBar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let barH = $state(0);
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} noindex />

<!-- The blocks sit straight inside the shell's <main>, as on the live page (a wrapper here would
     drop the frame's width, padding and gaps), so the bar, which is fixed and makes its own room,
     comes after them. -->
<PageBlocks blocks={data.meta.blocks} live={{ ...data.live, job: 'any' }} />

<PreviewBar
	bind:height={barH}
	words={data.saved
		? `This is the saved copy of ${data.info.label}. Visitors see the published page.`
		: `Nothing saved yet: this is ${data.info.label} as visitors see it now.`}
/>
