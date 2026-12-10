<script lang="ts">
	// An "add" or "edit" form that opens in place under a Button: the hub's own disclosure
	// (DESIGN.md "Shared elements, reveal and things appearing"), never a bare <details>.
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';

	let { label, children, tour }: { label: string; children: Snippet; tour?: string } = $props();

	let open = $state(false);
	const panel = `bd-${Math.random().toString(36).slice(2, 8)}`;
</script>

<div class="band-disclose" data-tour={tour}>
	<Button
		variant="secondary"
		size="sm"
		aria-expanded={open}
		aria-controls={panel}
		onclick={() => (open = !open)}
	>
		{label}
	</Button>
	{#if open}
		<div class="panel" id={panel} transition:expand>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.band-disclose {
		margin-top: var(--s-4);
		display: grid;
		gap: var(--s-3);
		justify-items: start;
	}
	.panel {
		display: grid;
		gap: var(--s-3);
		justify-self: stretch;
	}
</style>
