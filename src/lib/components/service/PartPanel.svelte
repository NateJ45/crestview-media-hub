<script lang="ts">
	// "Your part" in the service page's panel: it is streamed, so it shows its outline
	// until it is in, and says so with "Try again" when it did not come.
	import type { YourPart } from '#lib/your-part.js';
	import { Streamed } from '#lib/components/ui/index.js';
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

<Streamed value={yours} words="Your part did not load." label="Loading your part">
	{#snippet children(part)}<YourPartView {part} {cant} />{/snippet}
</Streamed>
