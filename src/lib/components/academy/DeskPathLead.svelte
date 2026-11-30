<script lang="ts">
	// The Sound job path's lead block (DESIGN.md "Ways into the sound desk"): the sound desk
	// trainer as the place to start, above the steps, with its modes as rows. A mode with an
	// address of its own is a link to it; Rotate in 3D lives inside Explore, so it is named,
	// not linked twice. The page shows this only to people who may open the trainer.
	import { Badge, Card, ListRow } from '#lib/components/ui/index.js';
	import { DESK_HREF, DESK_MODES, deskLine } from '#lib/desk-entry.js';

	let { checked }: { checked: boolean } = $props();
</script>

<Card
	tour="path-desk"
	title="Start at the desk"
	sem="job-sound"
	pad="flush"
	link={{ href: DESK_HREF, label: 'Open the desk' }}
>
	<div class="intro">
		<p>The sound desk trainer is the place to start. {deskLine()}</p>
		{#if !checked}<Badge tone="info">Being checked against the booth</Badge>{/if}
	</div>
	<ul class="ui-list">
		{#each DESK_MODES as m (m.id)}
			{#if m.href}
				<ListRow title={m.label} meta={m.what} href={m.href} />
			{:else}
				<ListRow title={m.label} meta={m.what} />
			{/if}
		{/each}
	</ul>
</Card>

<style>
	.intro {
		display: grid;
		gap: 8px;
		justify-items: start;
		padding: 12px var(--gutter) 4px;
	}
	.intro p {
		margin: 0;
	}
</style>
