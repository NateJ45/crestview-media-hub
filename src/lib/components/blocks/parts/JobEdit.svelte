<script lang="ts">
	// A small, quiet "Edit job wording" beside a job's button, for signed-in editors only (root
	// layout `canEditPages`, the same pages.edit the editor checks). Never a lead element.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';

	let { jobKey }: { jobKey: string } = $props();
</script>

{#if page.data.canEditPages}
	<EditThis href="/admin/content/jobs/{jobKey}" label="Edit job wording" />
{/if}
