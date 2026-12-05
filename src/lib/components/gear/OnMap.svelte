<script lang="ts">
	// "Show on the map": one button for each booth map that holds this gear item, opening that
	// map with the item's box picked.
	import { Button } from '#lib/components/ui/index.js';
	import { mapHref } from '#lib/gear-map.js';

	let { maps }: { maps: { id: string; name: string; boxId: string }[] } = $props();
</script>

{#if maps.length}
	<p class="onmap">
		{#each maps as m (m.id)}
			<Button variant="secondary" icon="route" href="{mapHref(m.id)}?pick={m.boxId}">
				Show on the map{maps.length > 1 ? `: ${m.name}` : ''}
			</Button>
		{/each}
	</p>
{/if}

<style>
	.onmap {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin: 0;
	}
</style>
