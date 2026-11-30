<script lang="ts">
	// The sound desk trainer's mode switch, Explore, Try it or Check yourself (DESIGN.md "Sound desk trainer"),
	// kept in `?mode=try` or `?mode=check` with a shallow URL change so the pictures stay loaded.
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';

	let { mode = $bindable('explore') }: { mode?: string } = $props();

	const MODES = [
		{ value: 'explore', label: 'Explore' },
		{ value: 'try', label: 'Try it' },
		{ value: 'check', label: 'Check yourself' }
	];

	function setMode(m: string) {
		const url = new URL(page.url.href);
		if (m === 'try' || m === 'check') url.searchParams.set('mode', m);
		else url.searchParams.delete('mode');
		url.searchParams.delete('c');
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
