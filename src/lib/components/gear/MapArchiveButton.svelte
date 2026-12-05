<script lang="ts">
	// One quiet button that posts a map id to a page action (archive or bring back).
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';

	let { id, action, label }: { id: string; action: 'archive' | 'unarchive'; label: string } =
		$props();
</script>

<form method="post" action="?/{action}" use:enhance>
	<input type="hidden" name="id" value={id} />
	<Button type="submit" variant="quiet" size="sm">{label}</Button>
</form>
