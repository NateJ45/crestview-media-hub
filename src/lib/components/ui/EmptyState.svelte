<script lang="ts">
	// What a card or page shows when there is nothing yet: an icon in a soft circle, a
	// plain sentence title, one line of what happens next, and at most one action (the page or
	// card header's own action, repeated as the button while the list is empty). One surface:
	// it sits straight on the card or panel it is in, never in a well or frame of its own.
	// `compact` puts a small icon inline beside the title, left-aligned, for a board
	// column or a one-line card that keeps its structure visible.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import Button from './Button.svelte';
	import Sketch from './Sketch.svelte';
	import { sketchForIcon, type SketchName } from '#lib/sketches.js';
	import { SEMANTICS, type Hue } from '#lib/semantics.js';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		title,
		icon = 'calendar',
		art,
		compact = false,
		hue,
		kind = 'first',
		variant = 'card',
		onclear,
		children,
		action
	}: {
		/** Optional for `kind="filtered"`, which has the default "Nothing matches these filters". */
		title?: string;
		icon?: IconName;
		/** The drawing in the icon's place (DESIGN.md "Sketches"). Default: the one that goes with
		 * the icon. `null` keeps the icon, for anything that went wrong. Never with `compact` or a
		 * filtered list. */
		art?: SketchName | null;
		compact?: boolean;
		/** The ring's hue. Default: the first entry in #lib/semantics.ts that uses this icon. */
		hue?: Hue;
		/** `first` (default): never had any. `filtered`: a "Clear filters" button calls `onclear`.
		 * `done` and `nobody`: nothing can be done, so never a button. */
		kind?: 'first' | 'filtered' | 'done' | 'nobody';
		/** `card` (default): the icon, title and action. `line`: one grey line, no icon.
		 * `end`: a quiet centred closing line for the end of a finished list. */
		variant?: 'card' | 'line' | 'end';
		/** `filtered`: what the "Clear filters" button does. */
		onclear?: () => void;
		children?: Snippet;
		action?: Snippet;
	} = $props();

	const words = $derived(title ?? (kind === 'filtered' ? 'Nothing matches these filters' : ''));

	const drawing = $derived(
		compact || kind === 'filtered' || art === null ? null : (art ?? sketchForIcon(icon))
	);
	const tone = $derived(
		hue ?? Object.values(SEMANTICS).find((e) => e.icon === icon)?.hue ?? 'blue'
	);
</script>

{#if variant === 'line' || variant === 'end'}
	<p class="plain" class:end={variant === 'end'}>
		{words}{#if children}{' '}{@render children()}{/if}
	</p>
{:else}
	<div class="empty" class:compact>
		{#if drawing}
			<Sketch name={drawing} size={art ? 120 : 96} />
		{:else}
			<span class="ring" data-hue={tone} aria-hidden="true">
				<Icon name={icon} size={compact ? 18 : 26} />
			</span>
		{/if}
		<p class="title">{words}</p>
		{#if children}<div class="body">{@render children()}</div>{/if}
		{#if kind === 'filtered'}
			<div class="action">
				<Button variant="secondary" size="sm" onclick={() => onclear?.()}>Clear filters</Button>
			</div>
		{:else if action && kind === 'first'}
			<div class="action">{@render action()}</div>
		{/if}
	</div>
{/if}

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
	.plain {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		text-wrap: pretty;
	}
	.plain.end {
		text-align: center;
		padding: var(--s-5) var(--s-4);
	}
	/* A plain grey glyph, no tile or round well behind it (the calmer hub). */
	.ring {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--ink3);
		margin-bottom: var(--s-1);
	}
	.title {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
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
		margin: 0;
	}
	.compact .title {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.compact .body,
	.compact .action {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
