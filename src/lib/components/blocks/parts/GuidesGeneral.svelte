<script lang="ts">
	// Learn: the guides about the whole room.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import { SectionHeader } from '#lib/components/ui/index.js';
	import { guidesFor } from '#lib/content/learn.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const general = guidesFor('general');
</script>

<section class="block" aria-labelledby={headId} use:reveal>
	<SectionHeader id={headId} title={block.title} lede={block.lede} link={block.link ?? undefined} />
	<div class="grid-auto">
		{#each general as g (g.href)}
			<GuideCard guide={g} />
		{/each}
	</div>
</section>

<style>
	.block {
		display: grid;
		gap: var(--s-5);
		margin-bottom: var(--s-12);
	}
</style>
