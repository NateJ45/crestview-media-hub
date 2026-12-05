<script lang="ts">
	// Under a Sunday crew room's ticket (DESIGN.md "Chat", "Crew rooms"): one calm line for where the
	// Sunday is (`sundayStatus`, from the room's phase and the service's own state, never a time
	// compared here), and, for the people who see the booth lamps, the OBS stream lamp from the
	// booth bridge: a word and a line beside the bulb, amber only for dropped frames, never red,
	// nothing pulses. No lamp (the link is off or silent), no card.
	import SystemsStrip from '../admin/SystemsStrip.svelte';
	import type { SystemLamp } from '#lib/console-systems.js';

	let { status, stream = null }: { status: string; stream?: SystemLamp | null } = $props();
</script>

<div class="crew-status">
	<p class="line" role="status">{status}</p>
	{#if stream}
		<SystemsStrip lamps={[stream]} label="Stream" tour="crew-stream" />
	{/if}
</div>

<style>
	.crew-status {
		display: grid;
		gap: var(--s-2);
		margin: var(--s-2) var(--s-4) 0;
		min-width: 0;
	}
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
</style>
