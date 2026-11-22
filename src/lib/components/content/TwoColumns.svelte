<script lang="ts">
	// Two stacks of cards side by side from 1024px, one stack on phones (an editor with the
	// list on the left and the fields and preview on the right).
	import type { Snippet } from 'svelte';

	let { left, right }: { left: Snippet; right: Snippet } = $props();
</script>

<div class="cols">
	<div class="col">{@render left()}</div>
	<div class="col">{@render right()}</div>
</div>

<style>
	.cols {
		display: grid;
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.cols {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
