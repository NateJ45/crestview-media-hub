<script lang="ts" module>
	// One docked bar a page: a second mount warns in dev and draws nothing.
	let mounted = 0;
</script>

<script lang="ts">
	// The docked action bar (DESIGN.md "Phone kit", "Docked action bar"). Below 1024px it is
	// fixed to the bottom of the window, directly on the tab bar (or on the bottom edge where
	// there is no bar): the page's one job, by the thumb. It measures itself and sets
	// `--action-clear`, so the page, toasts and moments stay above it. From 1024px it is a
	// sticky strip at the foot of its container (`desktop="foot"`), a static row
	// (`"inline"`), or nothing (`"hide"`: the header shows the same action there).
	// One per page; never on a public page or a page with the live strip. It steps aside while
	// a `BulkBar` is up.
	import { onMount, type Snippet } from 'svelte';
	import { dev } from '$app/env';
	import ActionButton from './ActionButton.svelte';
	import { bulk } from './bulk.svelte.js';
	import type { Action } from './action.js';

	let {
		primary,
		secondary,
		back,
		note,
		lead,
		status,
		tone = 'primary',
		beside = false,
		desktop = 'foot',
		size = 'lg',
		hidden = false,
		label = 'Page actions'
	}: {
		/** The page's one filled button, at the right. With none the bar draws nothing. */
		primary?: Action;
		/** The other way on, outlined, left of the primary. */
		secondary?: Action;
		/** A quiet way back, far left (a lesson's "Back"). */
		back?: Action;
		/** One line above the buttons ("Unsaved changes"), said politely once. */
		note?: string;
		/** A small thing beside the note: a meter, a `StatusChip`. */
		lead?: Snippet;
		/** Drawn in place of the buttons: the done state in the same footprint ("You're checked
		 *  in" with Undo). With it the bar shows even with no `primary`. */
		status?: Snippet;
		/** `secondary` draws the main button outlined: a way back out ("Not ready after all") or
		 *  a bar whose job is its `lead` (a meter and a state), not the page's one filled job. */
		tone?: 'primary' | 'secondary';
		/** The `lead` sits left of the buttons on one row (a meter and a state beside a small
		 *  button) instead of on a line above them. */
		beside?: boolean;
		/** From 1024px: a sticky foot, a static row, or nothing. */
		desktop?: 'foot' | 'inline' | 'hide';
		/** `xl`: the live and station buttons (56px, 64px in Large text). */
		size?: 'lg' | 'xl';
		/** Keep it mounted but out of sight (a step with no action). */
		hidden?: boolean;
		/** The landmark's name. */
		label?: string;
	} = $props();

	let el = $state<HTMLDivElement>();
	let row = $state<HTMLDivElement>();
	let dup = $state(false);
	/** No signed-in frame around it (a one-tap page): it sits on the bottom edge itself. */
	let bare = $state(false);
	/** The buttons cannot share one line: primary at the bottom, the rest above. */
	let stacked = $state(false);

	const shown = $derived((!!primary || !!status) && !hidden && !dup && !bulk.active);
	// The reason a disabled primary gives takes the note's place: touch has no tooltip.
	const line = $derived(
		primary?.disabled && primary.disabledReason ? primary.disabledReason : note
	);
	const busy = $derived(!!primary?.busy || !!secondary?.busy);

	onMount(() => {
		if (mounted > 0) {
			dup = true;
			if (dev) console.warn('ActionBar: one per page. The second one was not drawn.');
			return;
		}
		mounted += 1;
		bare = !document.querySelector('[data-app-shell]');
		return () => {
			mounted -= 1;
		};
	});

	// A button's own width, whatever the layout has stretched it to.
	function natural(b: Element): number {
		const cs = getComputedStyle(b);
		const kids = Array.from(b.children) as HTMLElement[];
		const gap = parseFloat(cs.columnGap) || 0;
		return (
			parseFloat(cs.paddingLeft) +
			parseFloat(cs.paddingRight) +
			kids.reduce((n, k) => n + k.offsetWidth, 0) +
			gap * Math.max(0, kids.length - 1)
		);
	}

	// Its height is the page's bottom clearance while it is fixed; whether the row fits is
	// measured, as Card does for its header.
	$effect(() => {
		const node = el;
		const r = row;
		if (!node || !shown) return;
		const root = document.documentElement;
		const fit = () => {
			const fixed = getComputedStyle(node).position === 'fixed';
			root.style.setProperty('--action-clear', fixed ? `${node.offsetHeight}px` : '0px');
			// From 1024px a foot bar is sticky at the bottom right, where toasts sit: they stand above it.
			const foot = !fixed && getComputedStyle(node).position === 'sticky';
			root.style.setProperty('--action-foot', foot ? `${node.offsetHeight + 12}px` : '0px');
			const btns = Array.from(r?.querySelectorAll(':scope > .btn') ?? []);
			if (!r || btns.length < 2 || !fixed) {
				stacked = false;
				return;
			}
			const gap = parseFloat(getComputedStyle(r).columnGap) || 0;
			const need = btns.reduce((n, b) => n + natural(b), 0) + gap * (btns.length - 1);
			stacked = need > r.clientWidth + 0.5;
		};
		const ro = new ResizeObserver(fit);
		ro.observe(node);
		ro.observe(root);
		fit();
		return () => {
			ro.disconnect();
			root.style.removeProperty('--action-clear');
			root.style.removeProperty('--action-foot');
		};
	});
</script>

{#snippet btn(a: Action, variant: 'primary' | 'secondary' | 'quiet')}
	<ActionButton action={a} {variant} size="lg" hold={busy && !a.busy} />
{/snippet}

{#if shown}
	<div
		bind:this={el}
		class="ab {desktop} {size}"
		class:bare
		class:stacked
		class:solo={!secondary && !back}
		class:beside={beside && !!lead}
		role="region"
		aria-label={label}
	>
		{#if line || lead}
			<div class="top">
				{#if lead}<span class="lead">{@render lead()}</span>{/if}
				<p class="note" aria-live="polite">{line ?? ''}</p>
			</div>
		{/if}
		{#if status}
			<div class="row status">{@render status()}</div>
		{:else if primary}
			<div class="row" bind:this={row}>
				{#if back}{@render btn(back, 'quiet')}{/if}
				{#if secondary}{@render btn(secondary, 'secondary')}{/if}
				{@render btn(primary, tone)}
			</div>
		{/if}
	</div>
{/if}

<style>
	.ab {
		position: fixed;
		z-index: var(--z-dock);
		left: 0;
		right: 0;
		bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom) + var(--strip-clear));
		display: grid;
		gap: var(--s-1h);
		padding: var(--s-2) var(--gutter);
		border-top: 1px solid var(--ln);
		background: var(--sf);
		box-shadow: var(--e-2);
		animation: ab-in var(--dur-2) var(--ease-out) backwards;
	}
	/* With no tab bar under it, its own surface runs down through the safe area. */
	.ab.bare {
		bottom: 0;
		padding-bottom: calc(var(--s-2) + env(safe-area-inset-bottom));
	}
	@keyframes ab-in {
		from {
			opacity: 0;
			transform: translateY(var(--s-3));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes ab-in {
			from {
				opacity: 0;
			}
		}
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.lead {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.note {
		flex: 1;
		min-width: 0;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		line-height: var(--lh-snug);
	}
	.row {
		display: flex;
		gap: var(--s-2);
		min-width: 0;
	}
	/* Secondary and back keep their own width; the primary takes the rest. */
	.row > :global(.btn) {
		flex: 0 0 auto;
	}
	.row > :global(.btn:last-child) {
		flex: 1 1 0;
		min-width: 0;
	}
	.row.status {
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
	}
	/* Lead beside the buttons: the lead takes the room, the button keeps its own width. */
	.ab.beside {
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.ab.beside .top {
		overflow: hidden;
	}
	.ab.beside .lead {
		flex: 1 1 0;
		min-width: 0;
	}
	.ab.beside .lead > :global(*) {
		flex: 1 1 0;
		min-width: 0;
	}
	.ab.beside .row > :global(.btn:last-child) {
		flex: 0 0 auto;
	}
	.xl .row.status {
		min-height: var(--btn-h-xl);
	}
	.xl .row > :global(.btn) {
		min-height: var(--btn-h-xl);
	}
	/* Stacked (measured, or always in Large text): the primary at the bottom by the thumb, the
	   others sharing the line above it. */
	.ab.stacked .row {
		flex-wrap: wrap;
	}
	.ab.stacked .row > :global(.btn) {
		flex: 1 1 0;
	}
	.ab.stacked .row > :global(.btn.quiet) {
		flex: 0 0 auto;
	}
	.ab.stacked .row > :global(.btn:last-child) {
		flex: 1 0 100%;
	}
	:global(:root[data-text='large']) .ab:not(.solo) .row {
		flex-wrap: wrap;
	}
	:global(:root[data-text='large']) .ab:not(.solo) .row > :global(.btn) {
		flex: 1 1 0;
	}
	:global(:root[data-text='large']) .ab:not(.solo) .row > :global(.btn.quiet) {
		flex: 0 0 auto;
	}
	:global(:root[data-text='large']) .ab:not(.solo) .row > :global(.btn:last-child) {
		flex: 1 0 100%;
	}
	@media (min-width: 1024px) {
		.ab,
		.ab.bare {
			position: sticky;
			bottom: var(--s-3);
			left: auto;
			right: auto;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: var(--s-2) var(--s-4);
			padding: var(--s-3) var(--s-4);
			border: 1px solid var(--ln);
			border-radius: var(--r-sm);
			box-shadow: none;
			animation: none;
		}
		.ab.inline {
			position: static;
			padding: 0;
			border: 0;
			background: transparent;
		}
		.ab.hide {
			display: none;
		}
		.row {
			grid-column: 2;
			justify-content: flex-end;
		}
		.row > :global(.btn:last-child),
		:global(:root[data-text='large']) .ab:not(.solo) .row > :global(.btn),
		:global(:root[data-text='large']) .ab:not(.solo) .row > :global(.btn:last-child) {
			flex: 0 0 auto;
		}
		:global(:root[data-text='large']) .ab:not(.solo) .row {
			flex-wrap: nowrap;
		}
		.note {
			font-size: var(--t-sm);
		}
	}
</style>
