<script lang="ts">
	// The sound desk trainer's mode switch, Explore or Try it (DESIGN.md "Sound desk trainer"),
	// kept in `?mode=try` with a shallow URL change so the pictures stay loaded.
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';

	let { mode = $bindable('explore') }: { mode?: string } = $props();

	const MODES = [
		{ value: 'explore', label: 'Explore' },
		{ value: 'try', label: 'Try it' }
	];

	function setMode(m: string) {
		const url = new URL(page.url.href);
		if (m === 'try') url.searchParams.set('mode', 'try');
		else url.searchParams.delete('mode');
		replaceState(url, {});
	}
</script>

<div class="modes">
	<Segmented
		name="desk-mode"
		legend="How to use the sound desk trainer"
		options={MODES}
		bind:value={mode}
		onchange={setMode}
	/>
</div>

<style>
	.modes {
		display: flex;
	}
</style>
