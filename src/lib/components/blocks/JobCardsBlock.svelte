<script lang="ts">
	// The jobs: cards on the home page, tabs on the jobs page.
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import JobCardsCarousel from './parts/JobCardsCarousel.svelte';
	import JobCardsFan from './parts/JobCardsFan.svelte';
	import JobCardsGrid from './parts/JobCardsGrid.svelte';
	import JobCardsStory from './parts/JobCardsStory.svelte';
	import JobCardsTabs from './parts/JobCardsTabs.svelte';

	let { block }: { block: JobCardsBlock } = $props();
</script>

{#if block.variant === 'tabs'}
	<JobCardsTabs {block} />
{:else if block.variant === 'carousel'}
	<JobCardsCarousel {block} />
{:else if block.variant === 'story'}
	<JobCardsStory {block} />
{:else if block.variant === 'fan'}
	<JobCardsFan {block} />
{:else}
	<JobCardsGrid {block} />
{/if}
