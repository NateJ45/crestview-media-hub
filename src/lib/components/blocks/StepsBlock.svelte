<script lang="ts">
	// Steps: the week as a timeline (with the at-a-glance card), an open-one-at-a-time list,
	// or a row of facts.
	import type { StepsBlock } from '#lib/blocks/types.js';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import StepsAccordion from './parts/StepsAccordion.svelte';
	import StepsFaq from './parts/StepsFaq.svelte';
	import StepsDay from './parts/StepsDay.svelte';
	import StepsFacts from './parts/StepsFacts.svelte';
	import StepsProcess from './parts/StepsProcess.svelte';
	import StepsStack from './parts/StepsStack.svelte';
	import StepsTimeline from './parts/StepsTimeline.svelte';

	let { block }: { block: StepsBlock } = $props();
</script>

{#if block.variant === 'timeline'}
	<StepsTimeline {block} />
{:else if block.variant === 'accordion'}
	<StepsAccordion {block} />
{:else if block.variant === 'stack'}
	<StepsStack {block} />
{:else if block.variant === 'process'}
	<StepsProcess {block} />
{:else if block.variant === 'day'}
	<StepsDay {block} />
{:else if block.variant === 'faq'}
	<StepsFaq {block} />
{:else if block.title}
	<div class="with-head" id={block.id}>
		<SectionHeader display id="{block.id}-h" title={block.title} />
		<StepsFacts {block} />
	</div>
{:else}
	<div id={block.id}><StepsFacts {block} /></div>
{/if}

<style>
	/* A light band (the card colour) running the full width of the screen, so the page changes
	   surface here (DESIGN.md "Rhythm"). */
	.with-head {
		scroll-margin-top: var(--pub-anchor);
		position: relative;
		isolation: isolate;
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-section);
	}
	.with-head::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--sf);
		border-block: 1px solid var(--ln);
	}
</style>
