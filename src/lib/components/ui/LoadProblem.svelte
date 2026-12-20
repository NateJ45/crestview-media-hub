<script lang="ts">
	// A part of a page that did not load (DESIGN.md "Waiting"): what happened, in one sentence, and
	// "Try again". It sits where the part would be, under its own heading, never over the page.
	import Button from './Button.svelte';

	let {
		words = 'This did not load.',
		retry,
		busy = false,
		children
	}: {
		words?: string;
		retry: () => void;
		/** The second try is on its way. */
		busy?: boolean;
		/** Another way to it, after the sentence (a link to the full page). */
		children?: import('svelte').Snippet;
	} = $props();
</script>

<div class="problem">
	<p role="status">
		{words}{#if children}{' '}{@render children()}{/if}
	</p>
	<Button variant="secondary" size="sm" {busy} onclick={retry}>Try again</Button>
</div>

<style>
	.problem {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	p {
		flex: 1 1 14rem;
		margin: 0;
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
</style>
