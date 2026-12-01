<script lang="ts">
	// The foot of every trainer (desk, slides, stream): "Suggest a fix" for the words, which stay
	// in code, and, for people who may change hub settings, "Edit" to the "Being checked" marks.
	// docs/CONTENT-PLAN.md Phase 1 items 4 and 5.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import SuggestFix from '#lib/components/feedback/SuggestFix.svelte';
	import { editLinkFor } from '#lib/content-registry.js';

	let { title }: { title: string } = $props();

	const editHref = $derived(editLinkFor('settings', page.data.myRoles ?? []));
</script>

<div class="fix-row">
	<SuggestFix doing={`Words in the ${title.toLowerCase()} trainer`} />
	{#if editHref}<EditThis href={editHref} label={`Edit the "Being checked" mark`} />{/if}
</div>

<style>
	.fix-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-6);
	}
</style>
