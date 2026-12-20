<script lang="ts">
	// Interface sounds: Off (the default) or On. A tick, a confirm and a "station ready" note made
	// with Web Audio (src/lib/sound.ts), never audio files. Stored in a readable cookie like
	// Appearance and Text size. It needs JavaScript to make any sound, so it has no form fallback:
	// without scripts the sounds are simply off. Sits in the person's menu beside the other two.
	import { onMount } from 'svelte';
	import Segmented from './ui/Segmented.svelte';
	import { playSound, setSoundEnabled, soundEnabled } from '#lib/sound.js';

	let { compact = false }: { compact?: boolean } = $props();

	// The person's menu is in the page twice (popover and phone sheet): one shared radio name would
	// leave only one of them with a choice marked.
	const uid = $props.id();
	let value = $state<string>('off');
	onMount(() => {
		value = soundEnabled() ? 'on' : 'off';
	});

	const options = [
		{ value: 'off', label: 'Off' },
		{ value: 'on', label: 'On' }
	];
</script>

<div class="sound" class:compact>
	<p class="label">Interface sounds</p>
	<Segmented
		{options}
		bind:value
		name="sound-{uid}"
		legend="Interface sounds"
		onchange={(v) => {
			setSoundEnabled(v === 'on');
			// A sample, so the person hears what they switched on (inside their own tap).
			if (v === 'on') playSound('confirm');
		}}
	/>
</div>

<style>
	.sound {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		min-width: 0;
	}
	.label {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.compact {
		width: 100%;
	}
	.compact .label {
		font-size: var(--t-xs);
	}
	.sound.compact :global(.seg) {
		display: flex;
		width: 100%;
		flex-wrap: nowrap;
	}
	.sound.compact :global(.opt) {
		flex: 1 1 0;
	}
	.sound.compact :global(.opt span) {
		width: 100%;
		padding: 0 var(--s-1);
		font-size: var(--t-sm);
	}
</style>
