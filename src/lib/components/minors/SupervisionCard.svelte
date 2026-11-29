<script lang="ts">
	// The prompts above a working page (the schedule): a few rows at most before the list
	// scrolls, so the page under it stays in view. Nothing at all when there are none.
	import { Card } from '../ui/index.js';
	import SupervisionList from './SupervisionList.svelte';
	import type { SupervisionFlag } from '#lib/minors.js';

	let { flags }: { flags: SupervisionFlag[] } = $props();
</script>

{#if flags.length}
	<div class="supervise">
		<Card sem="supervision" title="Check supervision" figure={flags.length} pad="flush">
			<SupervisionList {flags} />
		</Card>
	</div>
{/if}

<style>
	.supervise {
		margin-bottom: var(--gutter);
	}
	.supervise :global(.ui-list) {
		max-height: calc(3 * var(--row-list));
		overflow-y: auto;
	}
</style>
