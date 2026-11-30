<script lang="ts">
	// The stream trainer's Try it (DESIGN.md "Stream trainer"): going live, watching it, and for
	// the Traditional set-up the camera shots. Each part is a closed practice: nothing here
	// touches the real stream.
	import { untrack } from 'svelte';
	import Segmented from '../ui/Segmented.svelte';
	import TryGoLive from './TryGoLive.svelte';
	import TryShots from './TryShots.svelte';
	import TryWatch from './TryWatch.svelte';
	import type { SetupId } from '#lib/content/stream-trainer.js';

	let { setup, start = 'live' }: { setup: SetupId; start?: string | null } = $props();

	const first = untrack(() => start);
	let part = $state(first === 'watch' || first === 'shots' ? first : 'live');
	const parts = $derived([
		{ value: 'live', label: 'Going live' },
		{ value: 'watch', label: 'Watching it' },
		...(setup === 'trad' ? [{ value: 'shots', label: 'Camera shots' }] : [])
	]);
	$effect.pre(() => {
		if (setup !== 'trad' && part === 'shots') part = 'live';
	});
</script>

<div class="try">
	<div class="parts">
		<Segmented name="stream-try" legend="Which part to try" options={parts} bind:value={part} />
	</div>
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
	.parts {
		display: flex;
	}
</style>
