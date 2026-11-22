<script lang="ts">
	// This Sunday, live from the rota: the on-air and next lamps (watch page).
	import { page } from '$app/state';
	import type { ThisSundayBlock } from '#lib/blocks/types.js';
	import OnAir from '#lib/components/public/OnAir.svelte';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';

	let { block }: { block: ThisSundayBlock } = $props();
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
</script>

<div class="onair-wrap {block.span ?? ''}"><OnAir day={thisSunday} /></div>

<style>
	.onair-wrap {
		margin-bottom: var(--s-6);
	}
</style>
