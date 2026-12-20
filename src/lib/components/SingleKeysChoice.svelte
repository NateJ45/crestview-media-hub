<script lang="ts">
	// Single keys, On (the default) or Off, for this browser (src/lib/single-keys.svelte.ts). In
	// Settings, "Look", and in the list of keys itself. It needs JavaScript, as the keys do.
	import { onMount } from 'svelte';
	import Segmented from './ui/Segmented.svelte';
	import { singleKeys } from '#lib/single-keys.svelte.js';

	let { name = 'single-keys' }: { /** Unique on the page. */ name?: string } = $props();

	// The server cannot know the choice, so it is drawn once the page is in the browser.
	let value = $state('on');
	onMount(() => {
		value = singleKeys.on ? 'on' : 'off';
	});
</script>

<Segmented
	options={[
		{ value: 'on', label: 'On' },
		{ value: 'off', label: 'Off' }
	]}
	bind:value={() => value, (v) => (value = v)}
	{name}
	legend="Single keys"
	onchange={(v) => (singleKeys.on = v === 'on')}
/>
