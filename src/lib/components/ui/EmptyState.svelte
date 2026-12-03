<script lang="ts">
	// What a card or page shows when there is nothing yet: an icon in a soft circle, a
	// plain sentence title, one line of what happens next, and at most one action (the page or
	// card header's own action, repeated as the button while the list is empty). One surface:
	// it sits straight on the card or panel it is in, never in a well or frame of its own.
	// `compact` puts a small icon inline beside the title, left-aligned, for a board
	// column or a one-line card that keeps its structure visible.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { SEMANTICS, type Hue } from '#lib/semantics.js';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		title,
		icon = 'calendar',
		compact = false,
		hue,
		children,
		action
	}: {
		title: string;
		icon?: IconName;
		compact?: boolean;
		/** The ring's hue. Default: the first entry in #lib/semantics.ts that uses this icon. */
		hue?: Hue;
		children?: Snippet;
		action?: Snippet;
	} = $props();

	const tone = $derived(
		hue ?? Object.values(SEMANTICS).find((e) => e.icon === icon)?.hue ?? 'blue'
	);
</script>

<div class="empty" class:compact>
	<span class="ring" data-hue={tone} aria-hidden="true">
		<Icon name={icon} size={compact ? 18 : 22} />
	</span>
	<p class="title">{title}</p>
	{#if children}<div class="body">{@render children()}</div>{/if}
	{#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--s-2);
		padding: var(--s-6) var(--s-4);
		/* Nothing here yet is a calm state on the surface it sits on: no well, no frame. */
	}
	.ring {
		width: 48px;
		height: 48px;
		border-radius: var(--r-pill);
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--huebg);
		color: var(--hue);
		margin-bottom: var(--s-1);
	}
	.title {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.body {
		color: var(--ink2);
		max-width: 44ch;
		text-wrap: pretty;
	}
	.action {
		margin-top: var(--s-2);
	}
	.compact {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		text-align: start;
		column-gap: var(--s-3);
		row-gap: var(--s-1);
		padding: var(--s-3) 0;
	}
	.compact .ring {
		width: 32px;
		height: 32px;
		margin: 0;
	}
	.compact .title {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.compact .body,
	.compact .action {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
