<script lang="ts">
	// Hidden form values from a plain object, one input per key. Keeps long save forms
	// short: the names are the form field names the server action reads.
	let { values }: { values: Record<string, string> } = $props();
</script>

{#each Object.entries(values) as [name, value] (name)}
	<input type="hidden" {name} {value} />
{/each}
