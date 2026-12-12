<script lang="ts">
	// Free guides from learn.ts (link-out only). The list itself stays in code; the block
	// holds the heading words and which list to show, and how it shows (open, folded behind a
	// row, or a browse row with its picture).
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import FoldRow from './parts/FoldRow.svelte';
	import GuidesBrowse from './parts/GuidesBrowse.svelte';
	import GuidesFly from './parts/GuidesFly.svelte';
	import GuidesByJob from './parts/GuidesByJob.svelte';
	import GuidesCreative from './parts/GuidesCreative.svelte';
	import GuidesGeneral from './parts/GuidesGeneral.svelte';
	import GuidesIndex from './parts/GuidesIndex.svelte';
	import GuidesStartHere from './parts/GuidesStartHere.svelte';
	import GuidesStarters from './parts/GuidesStarters.svelte';

	let { block }: { block: GuidesBlock } = $props();
</script>

{#snippet body()}
	{#if block.variant === 'fly'}
		<GuidesFly {block} />
	{:else if block.variant === 'starters'}
		<GuidesStarters {block} />
	{:else if block.variant === 'index'}
		<GuidesIndex {block} />
	{:else if block.variant === 'startHere'}
		<GuidesStartHere {block} />
	{:else if block.variant === 'byJob'}
		<GuidesByJob {block} />
	{:else if block.variant === 'creative'}
		<GuidesCreative {block} />
	{:else}
		<GuidesGeneral {block} />
	{/if}
{/snippet}

<!-- The block id on one wrapper whatever the variant, so the Dock and #links reach it. -->
<div id={block.id}>
	{#if block.fold === 'browse' && ['byJob', 'creative', 'general'].includes(block.variant)}
		<GuidesBrowse {block}>{@render body()}</GuidesBrowse>
	{:else if block.fold === 'folded' && ['byJob', 'creative', 'general'].includes(block.variant)}
		<FoldRow title={block.title}>{@render body()}</FoldRow>
	{:else}
		{@render body()}
	{/if}
</div>
