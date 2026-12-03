<script lang="ts">
	// One panel of `PhoneTabs`: below 1024px only the chosen panel shows; from 1024px all do.
	import type { Snippet } from 'svelte';

	let { id, current, children }: { id: string; current: string; children: Snippet } = $props();
</script>

<div class="tp" class:off={current !== id} data-panel={id}>{@render children()}</div>

<style>
	.tp {
		display: contents;
	}
	@media (max-width: 1023.98px) {
		.tp.off {
			display: none;
		}
	}
</style>
