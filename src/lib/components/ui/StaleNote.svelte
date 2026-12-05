<script lang="ts">
	// Beside a field whose saved value changed while the form was open: what it says now, and
	// the way out ("Use theirs"; Save again keeps yours). DESIGN.md "Admin, edit and settings
	// pages", record form.
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';

	let {
		title = 'Someone changed this while you were editing.',
		action = 'Use theirs',
		onuse,
		children
	}: {
		title?: string;
		/** The button's words; no button without `onuse`. */
		action?: string;
		onuse?: () => void;
		/** What it says now, and what Save again does. */
		children: Snippet;
	} = $props();
</script>

<div class="stale" role="alert">
	<p><strong>{title}</strong> {@render children()}</p>
	{#if onuse}
		<Button type="button" size="sm" variant="secondary" onclick={onuse}>{action}</Button>
	{/if}
</div>

<style>
	.stale {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--ink);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	p {
		margin: 0;
	}
</style>
