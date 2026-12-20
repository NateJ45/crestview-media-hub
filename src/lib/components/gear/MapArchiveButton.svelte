<script lang="ts">
	// One quiet button that posts an id to an action of the Booth map page (archive or bring back a
	// map, archive a plan). The address keeps `?view=manage`, so a form sent without JavaScript lands
	// back on the leaders' list and not on the one-map redirect.
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';

	let {
		id,
		action,
		label,
		hiddenLabel
	}: {
		id: string;
		action: 'archiveMap' | 'unarchiveMap' | 'archivePlan';
		label: string;
		/** The name of what it acts on, read out after the label. */
		hiddenLabel?: string;
	} = $props();
</script>

<form method="post" action="?view=manage&/{action}" use:enhance>
	<input type="hidden" name="id" value={id} />
	<Button type="submit" variant="quiet" size="sm">
		{label}{#if hiddenLabel}<span class="visually-hidden">: {hiddenLabel}</span>{/if}
	</Button>
</form>
