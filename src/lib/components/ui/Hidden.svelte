<script lang="ts">
	// Hidden form values, one input each, so a page does not write raw <input> tags for them.
	let { fields }: { fields: Record<string, string> } = $props();
</script>

{#each Object.entries(fields) as [name, value] (name)}
	<input type="hidden" {name} {value} />
{/each}
