<script lang="ts">
	// "Try a Sunday", built from blocks (src/lib/content/pages/try.ts). The form's last
	// answer and the job from the link reach the form block as live data.
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} image={data.shareImage} />

<PageBlocks
	blocks={data.meta.blocks}
	live={{ ...data.live, form, job: data.job, shadowSunday: data.shadowSunday }}
/>
