<script lang="ts">
	// The stream trainer's Try it (DESIGN.md "Stream trainer"): going live, watching it, and for
	// the Traditional set-up the camera shots. Each part is a closed practice: nothing here
	// touches the real stream.
	import TryGoLive from './TryGoLive.svelte';
	import TryShots from './TryShots.svelte';
	import TryWatch from './TryWatch.svelte';
	import type { SetupId } from '#lib/content/stream-trainer.js';

	// The page owns which part is on (its switch sits beside the set-up switch, in one Sheet on
	// a phone); a part this set-up has not got shows Going live.
	let { setup, part }: { setup: SetupId; part: string } = $props();
</script>

<div class="try">
	{#if part === 'watch'}
		<TryWatch {setup} />
	{:else if part === 'shots' && setup === 'trad'}
		<TryShots />
	{:else}
		<TryGoLive {setup} />
	{/if}
</div>

<style>
	.try {
		display: grid;
		gap: var(--gutter);
	}
</style>
