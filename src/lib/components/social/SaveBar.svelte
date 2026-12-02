<script lang="ts">
	// The post form's Save button and its "You have changes to save" line.
	import { Button } from '#lib/components/ui/index.js';

	let { busy, dirty }: { busy: boolean; dirty: boolean } = $props();
</script>

<div class="save">
	<Button {busy} icon="check" variant={dirty ? 'primary' : 'secondary'}>Save</Button>
	{#if dirty}<span class="quiet">You have changes to save.</span>{/if}
</div>

<style>
	.save {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
