<script lang="ts">
	// Learn: the tour of the desk (drawings and facts live in desk-tour.ts).
	import type { DeskTourBlock } from '#lib/blocks/types.js';
	import DeskTour from '#lib/components/public/DeskTour.svelte';
	import FoldRow from './parts/FoldRow.svelte';
	import { SectionHeader } from '#lib/components/ui/index.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: DeskTourBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

{#snippet body()}
	<section class="block" id={block.id} aria-labelledby={headId} use:reveal>
		<SectionHeader display id={headId} title={block.title} lede={block.lede} />
		<DeskTour />
	</section>
{/snippet}

{#if block.fold === 'folded'}
	<FoldRow title={block.title}>{@render body()}</FoldRow>
{:else}
	{@render body()}
{/if}

<style>
	.block {
		display: grid;
		gap: var(--s-5);
		margin-bottom: var(--s-12);
	}
</style>
