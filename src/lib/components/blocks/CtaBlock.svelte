<script lang="ts">
	// The "come and try it" prompt (JoinPrompt) with the block's words, facts and button.
	import type { CtaBlock } from '#lib/blocks/types.js';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';

	let { block }: { block: CtaBlock } = $props();
</script>

{#snippet prompt()}
	<JoinPrompt
		id="{block.id}-h"
		title={block.title}
		lede={block.lede}
		facts={block.facts}
		button={block.button}
		primary={block.emphasis === 'primary'}
		ask={block.ask}
		marquee={block.marquee ?? ''}
	/>
{/snippet}

{#if block.spacing === 'extra'}
	<div class="foot">{@render prompt()}</div>
{:else}
	{@render prompt()}
{/if}

<style>
	.foot {
		margin-top: var(--s-12);
	}
</style>
