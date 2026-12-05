<script lang="ts">
	// "Done" on one suggestion in the map editor: marks the Feedback item Done. The map itself only
	// changes when a leader saves it.
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';

	let { mapId, suggestionId }: { mapId: string; suggestionId: string } = $props();
</script>

<form method="post" action="/admin/gear/map/{mapId}?/done" use:enhance>
	<input type="hidden" name="id" value={suggestionId} />
	<Button type="submit" variant="quiet" size="sm">Done</Button>
</form>
