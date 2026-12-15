<script lang="ts">
	// How far someone is on a job, with a fixed status style (never the job's colour, which
	// belongs to the column header): Trained is a green check, Learning a half circle in the
	// learning hue (`state-learning` in semantics.ts: one answer everywhere, never amber),
	// anything else is muted words ("Not trained", "2 of 5 steps"). Draws a StatusChip.
	// The words always carry the meaning; shape and fill only help it scan. `short`: the glyph
	// alone on a phone (StatusChip `short`), for long lists with a StatusKey.
	import StatusChip from './StatusChip.svelte';

	let {
		level,
		words,
		short = false
	}: { level: 'trained' | 'learning' | 'none'; words?: string; short?: boolean } = $props();
	const text = $derived(
		words ?? (level === 'trained' ? 'Trained' : level === 'learning' ? 'Learning' : 'Not trained')
	);
</script>

{#if level === 'trained'}
	<StatusChip state="state-done" label={text} {short} />
{:else if level === 'learning'}
	<StatusChip state="state-learning" label={text} {short} />
{:else}
	<!-- Quiet ink, like every other "not yet" word: a gap in a grid is not news. -->
	<span class="none"><StatusChip label={text} variant="text" /></span>
{/if}

<style>
	.none {
		display: contents;
	}
	.none :global(.sc) {
		color: var(--ink3);
		font-weight: var(--w-regular);
		white-space: nowrap; /* never one letter a line in a narrow cell */
	}
</style>
