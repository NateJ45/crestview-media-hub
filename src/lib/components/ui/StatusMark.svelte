<script lang="ts">
	// A short status in words with a small icon: "Confirmed", "Not yet", "Sam can't make it".
	// Quieter than a Badge, for inside table cells and lists. The words always carry the
	// meaning; the colour and icon are extra. Draws a StatusChip in its quiet `text` form.
	import type { Snippet } from 'svelte';
	import StatusChip from './StatusChip.svelte';

	let { tone = 'ok', children }: { tone?: 'ok' | 'neutral' | 'bad'; children: Snippet } = $props();

	const state = $derived(
		tone === 'ok' ? 'state-confirmed' : tone === 'neutral' ? 'state-not-yet' : 'state-cant'
	);
</script>

<StatusChip {state} icon={tone === 'bad' ? 'close' : undefined} variant="text" {children} />
