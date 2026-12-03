<!--
  The parts of an email that fill themselves in, each as a chip in plain words with what it
  becomes. Words come from the caller (`email-token-words.ts`); nothing here is editable.
-->
<script lang="ts">
	import StatusChip from '#lib/components/ui/StatusChip.svelte';

	let { items }: { items: { key: string; word: string; means: string }[] } = $props();
</script>

<ul class="fills">
	{#each items as t (t.key)}
		<li><StatusChip label={t.word} /> {t.means}</li>
	{/each}
</ul>

<style>
	.fills {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
