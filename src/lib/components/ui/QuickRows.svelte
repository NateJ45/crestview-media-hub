<script lang="ts">
	// A ringed list of facts that are changed where they are read (DESIGN.md "Quick controls"): a
	// small heading, then a `QuickRow` each. For a side panel or a card; a whole settings page keeps
	// `SettingsGroup`.
	import type { Snippet } from 'svelte';

	let {
		title,
		aside,
		before,
		children
	}: {
		title: string;
		/** A quiet count or note at the heading's right ("5 trained, 2 learning"). */
		aside?: string;
		/** Between the heading and the list: a name box, one sentence. */
		before?: Snippet;
		children: Snippet;
	} = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id}>
	<div class="head">
		<h3 {id}>{title}</h3>
		{#if aside}<p>{aside}</p>{/if}
	</div>
	{@render before?.()}
	<ul>{@render children()}</ul>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	p {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
</style>
