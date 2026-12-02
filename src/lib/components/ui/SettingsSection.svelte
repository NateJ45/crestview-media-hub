<script lang="ts">
	// One section of a form-style settings page (My details): the same look as `SettingsGroup`
	// (DESIGN.md "Settings groups and rows"), an icon tile, a 20px title, an optional state chip
	// and a help line over ONE flat panel. Kept as its own name because these pages hand it padded
	// form content; put sections inside `<div class="settings">`.
	import type { Snippet } from 'svelte';
	import SettingsGroup from './SettingsGroup.svelte';

	let {
		id,
		title,
		help,
		sem,
		state,
		tone = 'neutral',
		tour,
		pad = 'md',
		extra,
		children
	}: {
		/** Anchor for links into the page (`#away`); the heading id is `<id>-h`. */
		id: string;
		title: string;
		help?: string;
		/** A key of `src/lib/semantics.ts` for the icon tile beside the title. */
		sem?: string;
		/** Where the section stands, in a word or two, as a chip on the heading line. */
		state?: string;
		tone?: 'neutral' | 'info' | 'ok' | 'warn';
		tour?: string;
		/** `md` and `lg` pad the panel; `flush` leaves it to the rows or list inside. */
		pad?: 'md' | 'lg' | 'flush';
		/** On the heading line, right (a link, a quiet button). */
		extra?: Snippet;
		children: Snippet;
	} = $props();
</script>

<SettingsGroup
	{id}
	{title}
	{help}
	{sem}
	{state}
	{tone}
	{tour}
	pad={pad === 'flush' ? 'rows' : 'body'}
	action={extra}
>
	{@render children()}
</SettingsGroup>

<style>
	:global(.settings) {
		container: settings / inline-size;
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
</style>
