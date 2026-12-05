<script lang="ts">
	// "Tap to show" (build A1): words a writer marked ||like this||, covered until the reader taps or
	// presses Enter. A real button, so it is keyboard reachable and says what it does; once shown it
	// stays shown for this view. Nothing is hidden from leaders' records: the words are on the page.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
	let shown = $state(false);
</script>

{#if shown}<span class="open">{@render children()}</span>{:else}<button
		type="button"
		class="cover"
		aria-label="Spoiler, tap to show"
		onclick={() => (shown = true)}
	>
		<span class="hide" aria-hidden="true">{@render children()}</span>
	</button>{/if}

<style>
	.cover {
		display: inline;
		padding: 0 var(--s-1);
		border: 0;
		border-radius: var(--r-xs);
		background: var(--ink2);
		color: transparent;
		font: inherit;
		cursor: pointer;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
		transition: background var(--dur-1) var(--ease-out);
	}
	.cover:hover {
		background: var(--ink);
	}
	.cover:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	/* The words keep their width under the cover but cannot be read or picked. */
	.hide {
		visibility: hidden;
	}
	.open {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf2);
	}
	@media (prefers-reduced-motion: reduce) {
		.cover {
			transition: none;
		}
	}
</style>
