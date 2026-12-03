<script lang="ts">
	// Appearance: System, Light or Dark. Applies at once (attribute + cookie, no reload).
	// Without JavaScript the same radios post to /theme, which sets the cookie and comes back.
	// Lives in the signed-in sidebar, the phone "More" sheet and the public footer.
	import { page } from '$app/state';
	import Segmented from './ui/Segmented.svelte';
	import { parseTheme, setTheme, type ThemeChoiceValue } from '#lib/theme.js';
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

	let value = $state<string>(parseTheme(page.data.theme) ?? 'system');
	let js = $state(false);
	$effect(() => {
		js = true;
	});

	const options = [
		{ value: 'system', label: 'System' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];
</script>

<form
	method="POST"
	action="/theme"
	class="theme"
	class:compact
	class:on-dark={onDark}
	onsubmit={(e) => js && e.preventDefault()}
>
	<input type="hidden" name="next" value={page.url.pathname + page.url.search} />
	<p class="label" class:visually-hidden={hideLabel}>Appearance</p>
	<Segmented
		{options}
		bind:value
		name="theme"
		legend="Appearance"
		onchange={(v) => softSwap(() => setTheme(v as ThemeChoiceValue))}
	/>
	{#if !js}
		<button type="submit" class="apply">Apply</button>
	{/if}
</form>

<style>
	.theme {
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
	.theme.compact :global(.seg) {
		display: flex;
		width: 100%;
		flex-wrap: nowrap;
	}
	.theme.compact :global(.opt) {
		flex: 1 1 0;
	}
	.theme.compact :global(.opt span) {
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
		min-height: 44px;
		padding: 0 var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
	}
</style>
