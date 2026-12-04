<script lang="ts">
	// A headed Card whose body is `SettingRow`s divided by hairlines, with an optional help line
	// under the header: the dashboard form of a settings group (Switches, Search, Notifications to
	// phones). The rows' container is named `sgroup`, the name SettingRow's wide layout answers to.
	import type { Snippet } from 'svelte';
	import Card from './Card.svelte';

	let {
		title,
		sem,
		figure,
		figureTone = 'default',
		help,
		tour,
		action,
		children
	}: {
		title: string;
		sem?: string;
		figure?: string | number;
		figureTone?: 'default' | 'ok' | 'warn' | 'bad' | 'sky';
		help?: string;
		tour?: string;
		/** A link or quiet button on the header's line. */
		action?: Snippet;
		children: Snippet;
	} = $props();
</script>

<Card {title} {sem} {figure} {figureTone} {tour} {action} pad="flush">
	{#if help}<p class="help">{help}</p>{/if}
	<div class="rows">{@render children()}</div>
</Card>

<style>
	.help {
		margin: 0;
		padding: var(--s-3) var(--card-pad) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.rows {
		container: sgroup / inline-size;
	}
	.rows > :global(* + *) {
		border-top: 1px solid var(--ln);
	}
</style>
