<script lang="ts">
	// Learn: the guides about the whole room.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { guidesFor } from '#lib/content/learn.js';
	import { reveal } from '#lib/motion.js';
	import { page } from '$app/state';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const general = $derived(guidesFor('general', linksOf(page.data).guides));
</script>

<section class="block" aria-labelledby={headId} use:reveal>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>
	<div class="grid-auto">
		{#each general as g (g.href)}
			<GuideCard guide={g} />
		{/each}
	</div>
</section>

<style>
	.block {
		display: grid;
		gap: var(--pub-stack-2);
	}
</style>
