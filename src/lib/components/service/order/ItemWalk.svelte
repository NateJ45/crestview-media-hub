<script lang="ts">
	// "Item 3 of 12" with the arrows to the item before and after, at the top of an opened item: the
	// order stays in view and nothing closes between two items.
	import { IconButton } from '#lib/components/ui/index.js';

	let { index, total, onstep }: { index: number; total: number; onstep: (by: 1 | -1) => void } =
		$props();
</script>

<div class="walk">
	<p aria-live="polite">Item {index + 1} of {total}</p>
	<div>
		<IconButton
			icon="arrow-up"
			label="Previous item"
			disabled={index <= 0}
			onclick={() => onstep(-1)}
		/>
		<IconButton
			icon="arrow-down"
			label="Next item"
			disabled={index >= total - 1}
			onclick={() => onstep(1)}
		/>
	</div>
</div>

<style>
	.walk {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.walk div {
		display: flex;
		gap: var(--s-1);
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
</style>
