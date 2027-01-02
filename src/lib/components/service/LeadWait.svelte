<script lang="ts">
	// What a fill panel shows while its names are on the way, when they did not come, and when the
	// place has gone since (DESIGN.md "Open places you can press"). Drawn by every page that reads a
	// date's leader part into the side panel (`LeadReader`).
	import { Button, Skeleton } from '#lib/components/ui/index.js';
	import type { LeadReader } from './lead-reader.svelte.js';

	let { reader }: { reader: LeadReader } = $props();
</script>

{#if reader.phase === 'loading'}
	<Skeleton variant="rows" lines={5} label="Getting the names" />
{:else if reader.phase === 'failed'}
	<p role="alert">The names did not come. Check your connection, then try again.</p>
	<Button variant="secondary" onclick={() => void reader.retry()}>Try again</Button>
{:else}
	<p>There is nothing to change here now.</p>
{/if}
