<script lang="ts">
	// Learn: the tour of the desk (drawings and facts live in desk-tour.ts).
	import type { DeskTourBlock } from '#lib/blocks/types.js';
	import DeskTour from '#lib/components/public/DeskTour.svelte';
	import FoldRow from './parts/FoldRow.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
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
		gap: var(--pub-stack-2);
	}
</style>
