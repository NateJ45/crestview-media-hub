<script lang="ts">
	// The phone rule for control rows (docs/DESIGN.md "One-row toolbar"): a page shows ONE row of
	// chips or tabs under 640px. Wrap a view switch, a second chip row or a Segmented in this
	// and it sits inline from 640px (`controls` on the left, `extra` in `trail` on the right)
	// but behind the one "Filter (n)" button and its Sheet below 640px, never beside the tabs.
	// CSS decides which (`fold`), so nothing jumps while the page wakes up; the script then takes the
	// hidden row out, so its choices are never on the page twice.
	// `active` is how many of the folded picks are not the default.
	import type { Snippet } from 'svelte';
	import Toolbar from './Toolbar.svelte';
	import { phoneWidth } from '#lib/phone-width.svelte.js';

	let {
		label,
		sheetTitle = 'Filters',
		active = 0,
		tour,
		controls,
		extra,
		search
	}: {
		label: string;
		sheetTitle?: string;
		active?: number;
		tour?: string;
		/** Left of the row from 640px; in the Sheet below. */
		controls: Snippet;
		/** Right of the row from 640px (the period); in the Sheet below, after `controls`. */
		extra?: Snippet;
		search?: Snippet;
	} = $props();

	const phone = phoneWidth();
</script>

{#snippet folded()}
	{@render controls()}
	{#if extra}{@render extra()}{/if}
{/snippet}

<Toolbar
	{label}
	{sheetTitle}
	{active}
	{tour}
	{search}
	start={phone.narrow ? undefined : controls}
	trail={phone.narrow ? undefined : extra}
	end={folded}
	fold
/>
