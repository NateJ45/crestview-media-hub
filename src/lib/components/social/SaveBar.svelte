<script lang="ts">
	// The post form's Save bar: it rides along the foot of the window while the form scrolls
	// (sticky, above the phone tab bar), says "Unsaved changes" when there are some and "All
	// changes saved" when not, and Save is the primary only while there is something to save.
	import Icon from '../Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';

	let { busy, dirty }: { busy: boolean; dirty: boolean } = $props();
</script>

<div class="save" class:dirty>
	<span class="state" aria-live="polite">
		{#if dirty}
			<span class="dot" aria-hidden="true"></span>Unsaved changes
		{:else}
			<Icon name="check" size={14} stroke={2.4} />All changes saved
		{/if}
	</span>
	<Button
		type="submit"
		{busy}
		icon="check"
		variant={dirty ? 'primary' : 'secondary'}
		disabled={!dirty && !busy}
	>
		Save
	</Button>
</div>

<style>
	.save {
		position: sticky;
		bottom: calc(var(--tabbar-h) + var(--s-3));
		z-index: var(--z-sticky);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border: 1px solid var(--edge);
		border-radius: var(--r-lg);
		background: var(--card);
		transition:
			border-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.save.dirty {
		border-color: var(--acc);
		box-shadow: var(--elev-lifted);
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.dirty .state {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.dot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
	}
</style>
