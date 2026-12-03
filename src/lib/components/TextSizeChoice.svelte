<script lang="ts">
	// Text size: Compact, Standard or Large. Applies at once (attribute + cookie, no reload). Without
	// JavaScript the same radios post to /text, which sets the cookie and comes back.
	// Sits beside ThemeChoice: signed-in sidebar foot, phone "More" sheet, public footer.
	import { page } from '$app/state';
	import Segmented from './ui/Segmented.svelte';
	import { parseTextSize, setTextSize, type TextSize } from '#lib/text-size.js';
	import { softSwap } from '#lib/motion.js';

	let {
		compact = false,
		onDark = false,
		hideLabel = false
	}: {
		/** Tighter label and padding, for the sidebar foot. */
		compact?: boolean;
		/** Sits on the navy chrome (sidebar): the segmented control takes its tones from there. */
		onDark?: boolean;
		/** The label is read aloud only: a settings row names the control already. */
		hideLabel?: boolean;
	} = $props();

	let value = $state<string>(parseTextSize(page.data.text) ?? 'standard');
	let js = $state(false);
	$effect(() => {
		js = true;
	});

	const options = [
		{ value: 'compact', label: 'Compact' },
		{ value: 'standard', label: 'Standard' },
		{ value: 'large', label: 'Large' }
	];
</script>

<form
	method="POST"
	action="/text"
	class="text"
	class:compact
	class:on-dark={onDark}
	onsubmit={(e) => js && e.preventDefault()}
>
	<input type="hidden" name="next" value={page.url.pathname + page.url.search} />
	<p class="label" class:visually-hidden={hideLabel}>Text size</p>
	<Segmented
		{options}
		bind:value
		name="text"
		legend="Text size"
		onchange={(v) => softSwap(() => setTextSize(v as TextSize))}
	/>
	{#if !js}
		<button type="submit" class="apply">Apply</button>
	{/if}
</form>

<style>
	.text {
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
	.text.compact :global(.seg) {
		display: flex;
		width: 100%;
		flex-wrap: nowrap;
	}
	.text.compact :global(.opt) {
		flex: 1 1 0;
	}
	.text.compact :global(.opt span) {
		width: 100%;
		padding: 0 var(--s-1);
		font-size: var(--t-sm);
	}
	.on-dark {
		--sf2: rgba(255, 255, 255, 0.07);
		--sf: rgba(255, 255, 255, 0.18);
		--ln: var(--side-line);
		--ln2: rgba(255, 255, 255, 0.28);
		--ink: #ffffff;
		--ink2: var(--side-ink);
	}
	.on-dark .label {
		color: var(--side-ink);
	}
	.apply {
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
	}
</style>
