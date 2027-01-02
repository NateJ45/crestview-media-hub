<script lang="ts">
	// "Edit this guide", "Edit this lesson": a press turns the words on the page into the writing
	// area (wiki/edit-here.svelte.ts). It stays a real link to the full editor for a new tab.
	import { Button } from '#lib/components/ui/index.js';
	import type { EditHere } from '#lib/wiki/edit-here.svelte.js';

	let { edit, full = false }: { edit: EditHere; full?: boolean } = $props();
</script>

<span data-edit>
	<Button
		variant="secondary"
		size={full ? 'md' : 'sm'}
		{full}
		icon="edit"
		href={edit.at.full}
		onclick={edit.press}
	>
		{edit.opening ? 'Opening' : `Edit this ${edit.at.what}`}
	</Button>
</span>
