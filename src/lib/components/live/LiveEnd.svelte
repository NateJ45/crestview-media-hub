<script lang="ts">
	// "End service", for whoever may call: a quiet button up in the Now panel (away from Back and
	// Go, so a thumb mid-service never lands on it), behind a confirm, and an Undo toast for two
	// minutes afterwards that puts the run back on the item it was on. docs/DESIGN.md "Live Sunday".
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let { lr }: { lr: LiveRunClient } = $props();

	let open = $state(false);

	async function end() {
		const runId = lr.state.run?.id;
		if (await lr.call('end')) {
			open = false;
			lr.announceEnd(runId);
		}
	}
</script>

{#if lr.state.canCall}
	<Button variant="quiet" size="sm" icon="close" onclick={() => (open = true)}>End service</Button>
{/if}

<Sheet bind:open title="End the service?">
	<p>
		This finishes the call for everyone. The timeline and the show report are kept, and you can take
		it back for two minutes.
	</p>
	{#snippet footer()}
		<Button icon="check" busy={lr.busy} onclick={end}>End the service</Button>
		<Button variant="secondary" onclick={() => (open = false)}>Keep going</Button>
	{/snippet}
</Sheet>

<style>
	p {
		margin: 0;
	}
</style>
