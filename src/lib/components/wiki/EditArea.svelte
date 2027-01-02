<script lang="ts">
	// The words of a guide or a lesson, or the writing area in their place while a leader edits
	// them (wiki/edit-here.svelte.ts). Everything that would compete with writing (a check, the
	// docked foot, "Did this help?") goes in the children, so it steps aside by itself.
	import type { Snippet } from 'svelte';
	import type { EditHere } from '#lib/wiki/edit-here.svelte.js';

	let { edit, children }: { edit: EditHere; children: Snippet } = $props();
</script>

{#if edit.words && edit.Editor}
	<div bind:this={edit.area}>
		{#key edit.words}
			<edit.Editor
				id={edit.at.id}
				what={edit.at.what}
				note={edit.at.note}
				words={edit.words}
				place={edit.place}
				ondone={edit.done}
			/>
		{/key}
	</div>
{:else}
	{@render children()}
{/if}
