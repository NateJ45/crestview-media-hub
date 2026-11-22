<script lang="ts">
	// Steps: the week as a timeline (with the at-a-glance card), an open-one-at-a-time list,
	// or a row of facts.
	import type { StepsBlock } from '#lib/blocks/types.js';
	import StepsAccordion from './parts/StepsAccordion.svelte';
	import StepsFacts from './parts/StepsFacts.svelte';
	import StepsTimeline from './parts/StepsTimeline.svelte';

	let { block }: { block: StepsBlock } = $props();
</script>

{#if block.variant === 'timeline'}
	<StepsTimeline {block} />
{:else if block.variant === 'accordion'}
	<StepsAccordion {block} />
{:else}
	<StepsFacts {block} />
{/if}
