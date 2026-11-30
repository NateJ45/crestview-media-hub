<script lang="ts">
	// Two stacks of cards side by side when the room is 52rem wide, one stack on phones (an editor with the
	// list on the left and the fields and preview on the right).
	import type { Snippet } from 'svelte';

	let { left, right }: { left: Snippet; right: Snippet } = $props();
</script>

<div class="wrap">
	<div class="cols">
		<div class="col">{@render left()}</div>
		<div class="col">{@render right()}</div>
	</div>
</div>

<style>
	/* Two columns by the room this has (the editor frame's side column takes some), not by the window. */
	.wrap {
		container-type: inline-size;
		min-width: 0;
	}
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
	@container (min-width: 52rem) {
		.cols {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
