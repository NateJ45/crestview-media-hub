<script lang="ts">
	// This Sunday, live from the rota: the on-air and next lamps (watch page).
	import { page } from '$app/state';
	import type { ThisSundayBlock } from '#lib/blocks/types.js';
	import OnAir from '#lib/components/public/OnAir.svelte';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';

	let { block }: { block: ThisSundayBlock } = $props();
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
</script>

<div class="onair-wrap {block.span ?? ''}" id={block.id} data-joined>
	<OnAir day={thisSunday} />
</div>

<style>
	/* The status row belongs to the player under it: pull that block up to one --pub-stack-2. */
	.onair-wrap {
		margin-bottom: calc(var(--pub-stack-2) - var(--pub-section));
	}
</style>
