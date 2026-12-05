<script lang="ts">
	// "Show on the map": one button for each booth map that holds this gear item, opening that
	// map with the item's box picked, and under it the plain "If this is out" line (names of
	// equipment only, neutral words) so someone with a fault in hand sees what it takes down.
	import { Button } from '#lib/components/ui/index.js';
	import { mapHref } from '#lib/gear-map.js';

	let {
		maps,
		impact = []
	}: {
		maps: { id: string; name: string; boxId: string }[];
		impact?: { mapId: string; mapName: string; line: string }[];
	} = $props();
</script>

{#if maps.length}
	<div class="onmap">
		<p class="buttons">
			{#each maps as m (m.id)}
				<Button variant="secondary" icon="route" href="{mapHref(m.id)}?pick={m.boxId}">
					Show on the map{maps.length > 1 ? `: ${m.name}` : ''}
				</Button>
			{/each}
		</p>
		{#each impact as i (i.mapId)}
			<p class="impact">
				{#if impact.length > 1}<strong>{i.mapName}.</strong>{/if}
				{i.line}
			</p>
		{/each}
	</div>
{/if}

<style>
	.onmap {
		display: grid;
		gap: var(--s-2);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin: 0;
	}
	.impact {
		margin: 0;
		color: var(--ink2);
		max-width: 60ch;
	}
</style>
