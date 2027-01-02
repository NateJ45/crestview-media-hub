<script lang="ts">
	// Beside the writing area: what Publish does, and the way to what is not edited in place.
	import type { Snippet } from 'svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import type { EditHere } from '#lib/wiki/edit-here.svelte.js';

	let { edit, children }: { edit: EditHere; children: Snippet } = $props();
</script>

<Card class="pa-beside-only" title="Editing" pad="md">
	<p>
		Change any words, then Publish. The team keeps the old version until you do.
		{@render children()}
	</p>
	<Button variant="quiet" icon="edit" href={edit.at.full}>Open the full editor</Button>
</Card>

<style>
	p {
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
</style>
