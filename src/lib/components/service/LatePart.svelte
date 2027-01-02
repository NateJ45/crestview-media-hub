<script lang="ts" generics="T">
	// Draws code that comes late (`Late`, docs/PERFORMANCE.md "Budgets"): grey lines until it is
	// here, and "Try again" when it did not come.
	import type { Snippet } from 'svelte';
	import { Streamed } from '#lib/components/ui/index.js';
	import type { Late } from '#lib/late.svelte.js';

	let { late, children }: { late: Late<T>; children: Snippet<[NonNullable<T>]> } = $props();
</script>

{#if late.code}
	<Streamed value={late.code} retry={() => late.again()} lines={6} {children} />
{/if}
