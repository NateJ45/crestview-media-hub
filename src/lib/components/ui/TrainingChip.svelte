<script lang="ts">
	// How far someone is on a job, with a fixed status style (never the job's colour, which
	// belongs to the column header): Trained is solid green with a check, Learning is an amber
	// outline with a half circle, anything else is muted words ("Not trained", "2 of 5 steps").
	// The words always carry the meaning; shape and fill only help it scan.
	import Icon from '../Icon.svelte';

	let { level, words }: { level: 'trained' | 'learning' | 'none'; words?: string } = $props();
	const text = $derived(
		words ?? (level === 'trained' ? 'Trained' : level === 'learning' ? 'Learning' : 'Not trained')
	);
</script>

<span class="tc {level}">
	{#if level === 'trained'}
		<Icon name="check" size={14} stroke={2.6} />
	{:else if level === 'learning'}
		<svg class="half" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
			<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" />
			<path d="M7 1.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
		</svg>
	{/if}
	{text}
</span>

<style>
	.tc {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 24px;
		padding: 0 var(--s-2h);
		border-radius: var(--r-pill);
		font-size: var(--t-xs);
		font-weight: 650;
		line-height: var(--lh-head);
		white-space: nowrap;
	}
	.trained {
		background: var(--ok);
		color: var(--sf);
	}
	.learning {
		box-shadow: inset 0 0 0 1.5px var(--warn);
		color: var(--warn);
	}
	.none {
		padding: 0;
		color: var(--ink3);
		font-weight: var(--w-medium);
	}
</style>
