<script lang="ts">
	// How far someone is on a job, with a fixed status style (never the job's colour, which
	// belongs to the column header): Trained is a green check, Learning an amber half circle,
	// anything else is muted words ("Not trained", "2 of 5 steps"). Draws a StatusChip.
	// The words always carry the meaning; shape and fill only help it scan.
	import StatusChip from './StatusChip.svelte';

	let { level, words }: { level: 'trained' | 'learning' | 'none'; words?: string } = $props();
	const text = $derived(
		words ?? (level === 'trained' ? 'Trained' : level === 'learning' ? 'Learning' : 'Not trained')
	);
</script>

{#if level === 'trained'}
	<StatusChip state="state-done" label={text} />
{:else if level === 'learning'}
	<StatusChip label={text} tone="warn" icon="circle-half" />
{:else}
	<StatusChip label={text} variant="text" />
{/if}
