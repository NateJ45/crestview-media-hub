<script lang="ts">
	// The stream trainer's set-up switch (DESIGN.md "Stream trainer"), with where the picture
	// goes next written under it.
	import { byServiceTime } from '#lib/service-sort.js';
	import Icon from '../Icon.svelte';
	import type { Snippet } from 'svelte';
	import Segmented from '../ui/Segmented.svelte';
	import PhoneToolbar from '../ui/PhoneToolbar.svelte';
	import { SETUPS, type SetupId } from '#lib/content/stream-trainer.js';

	// `extra`: the page's other switch (Try it's part), in the same Sheet on a phone. `active`
	// counts its picks that are not the default.
	let {
		setup = $bindable('trad'),
		onchange,
		extra,
		active = 0
	}: { setup?: SetupId; onchange?: () => void; extra?: Snippet; active?: number } = $props();

	const SERVICE: Record<SetupId, string> = { trad: 'Traditional', contemp: 'Contemporary' };
	const byTime = byServiceTime();
	const options = SETUPS.toSorted((a, b) => byTime(SERVICE[a.id], SERVICE[b.id])).map((s) => ({
		value: s.id,
		label: s.label
	}));
	const info = $derived(SETUPS.find((s) => s.id === setup)!);
	const next = $derived(info.next[0].toUpperCase() + info.next.slice(1));
</script>

<div class="switch">
	<!-- The mode tabs are a phone's one row of chips: the set-up (and the part) sit behind "Filter". -->
	<PhoneToolbar
		label="Service set-up"
		sheetTitle="Set-up"
		active={(setup === 'trad' ? 0 : 1) + active}
		{extra}
	>
		{#snippet controls()}
			<Segmented
				name="stream-setup"
				legend="Which service set-up"
				{options}
				bind:value={setup}
				onchange={() => onchange?.()}
			/>
		{/snippet}
	</PhoneToolbar>
	<p class="flow">
		<Icon name="route" size={16} />
		<span>{info.sender} <strong>{next}.</strong></span>
	</p>
</div>

<style>
	.switch {
		display: grid;
		gap: var(--s-2);
	}
	.flow {
		display: flex;
		gap: var(--s-1h);
		align-items: baseline;
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.flow :global(svg) {
		flex: none;
		align-self: center;
	}
</style>
