<script lang="ts">
	// Steps: the week as a timeline (with the at-a-glance card), an open-one-at-a-time list,
	// or a row of facts.
	import type { StepsBlock } from '#lib/blocks/types.js';
	import { SectionHeader } from '#lib/components/ui/index.js';
	import StepsAccordion from './parts/StepsAccordion.svelte';
	import StepsFaq from './parts/StepsFaq.svelte';
	import StepsFacts from './parts/StepsFacts.svelte';
	import StepsTimeline from './parts/StepsTimeline.svelte';

	let { block }: { block: StepsBlock } = $props();
</script>

{#if block.variant === 'timeline'}
	<StepsTimeline {block} />
{:else if block.variant === 'accordion'}
	<StepsAccordion {block} />
{:else if block.variant === 'faq'}
	<StepsFaq {block} />
{:else if block.title}
	<div class="with-head" id={block.id}>
		<SectionHeader display id="{block.id}-h" title={block.title} />
		<StepsFacts {block} />
	</div>
{:else}
	<StepsFacts {block} />
{/if}

<style>
	.with-head {
		scroll-margin-top: var(--sticky-top);
		display: grid;
		gap: var(--s-4);
	}
</style>
