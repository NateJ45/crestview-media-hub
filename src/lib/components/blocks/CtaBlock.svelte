<script lang="ts">
	// The "come and try it" prompt (JoinPrompt) with the block's words, facts and button.
	import type { CtaBlock } from '#lib/blocks/types.js';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';

	let { block }: { block: CtaBlock } = $props();
</script>

<!-- `spacing: 'extra'` once added a margin here; the page rhythm now spaces every closing panel. -->
<JoinPrompt
	anchor={block.id}
	id="{block.id}-h"
	title={block.title}
	lede={block.lede}
	facts={block.facts}
	button={block.button}
	primary={block.emphasis === 'primary'}
	ask={block.ask}
	marquee={block.marquee ?? ''}
/>
