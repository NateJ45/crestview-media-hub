<!--
  Quiet desk text and a wrapping row of small buttons, so a leaders' page needs no CSS of its
  own for them. `kind="text"` is a grey paragraph, `"inline"` a grey word in a row of actions
  ("View only"), `"row"` a wrapping group (pass `label` to name it for a screen reader).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		kind = 'text',
		label,
		children
	}: { kind?: 'text' | 'inline' | 'row'; label?: string; children: Snippet } = $props();
</script>

{#if kind === 'row'}
	<div class="row" role="group" aria-label={label}>{@render children()}</div>
{:else if kind === 'inline'}
	<span class="quiet">{@render children()}</span>
{:else}
	<p class="quiet text">{@render children()}</p>
{/if}

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.quiet {
		color: var(--ink3);
	}
	.text {
		margin: 0;
	}
</style>
