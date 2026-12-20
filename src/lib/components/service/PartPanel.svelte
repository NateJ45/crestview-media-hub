<script lang="ts">
	// "Your part" in the service page's panel: it is streamed, so it says so until it is in.
	import type { YourPart } from '#lib/your-part.js';
	import YourPartView from './YourPart.svelte';

	let {
		yours,
		cant = null
	}: {
		yours: Promise<YourPart | null>;
		/** Open with "I can't make it" already unfolded for this one (a `DayAsk` key). */
		cant?: string | null;
	} = $props();
</script>

{#await yours}
	<p>Loading your part.</p>
{:then part}
	{#if part}
		<YourPartView {part} {cant} />
	{:else}
		<p>Your part could not be loaded. Try again in a moment.</p>
	{/if}
{/await}

<style>
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
