<script lang="ts">
	// The open and close of an in-place expander: the height eases between 0fr and 1fr, so
	// neighbours only reflow naturally. Closed content is inert and hidden from tab and
	// screen readers. Reduced motion: no transition.
	import type { Snippet } from 'svelte';

	let { open, id, children }: { open: boolean; id: string; children: Snippet } = $props();
</script>

<div class="clip" class:open {id} inert={!open}>
	<div class="inner">{@render children()}</div>
</div>

<style>
	.clip {
		display: grid;
		grid-template-rows: 0fr;
		visibility: hidden;
		transition:
			grid-template-rows var(--dur-2) var(--ease-out),
			visibility 0s linear var(--dur-2);
	}
	.clip.open {
		grid-template-rows: 1fr;
		visibility: visible;
		transition:
			grid-template-rows var(--dur-2) var(--ease-out),
			visibility 0s;
	}
	.inner {
		min-height: 0;
		overflow: hidden;
	}
	@media (prefers-reduced-motion: reduce) {
		.clip,
		.clip.open {
			transition: none;
		}
	}
</style>
