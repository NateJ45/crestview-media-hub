<script lang="ts">
	// The saved working copy of a public page, drawn the way visitors would see it, under a
	// slim bar that says it is not live. Never indexed (Seo noindex and the x-robots-tag).
	import Seo from '#lib/components/Seo.svelte';
	import PageBlocks from '#lib/components/blocks/PageBlocks.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title={data.meta.seo.title} description={data.meta.seo.description} noindex />

<div class="pv-bar" role="status">
	<strong>Preview, not live.</strong>
	<span>
		{data.saved
			? `This is the saved copy of ${data.info.label}. Visitors see the published page.`
			: `Nothing saved yet: this is ${data.info.label} as visitors see it now.`}
	</span>
</div>

<PageBlocks blocks={data.meta.blocks} live={{ roles: data.roles, job: 'any' }} />

<style>
	.pv-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		padding: var(--s-2) var(--gutter);
		background: var(--warnbg);
		color: var(--ink);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
	.pv-bar strong {
		color: var(--warn);
	}
</style>
