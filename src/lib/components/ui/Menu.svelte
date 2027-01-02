<script lang="ts">
	// A worded button ("More") that opens a list of actions, or with `icon` a 32px icon button
	// (the "more" dots) that must still carry its `label` (aria-label and tooltip). Arrow keys,
	// Home and End move, Esc closes and returns focus to the button, Tab leaves. With a mouse
	// the list is a popover (top layer), so no card or panel can clip it. On touch (`pointer:
	// coarse`) or under 640px it opens as the one `Sheet` instead, items as 48px rows, the
	// danger item last as always (DESIGN.md "Phone kit", M21).
	import { onMount } from 'svelte';
	import Icon from '../Icon.svelte';
	import Sheet from './Sheet.svelte';
	import Tooltip from './Tooltip.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	type Item = {
		label: string;
		href?: string;
		onselect?: () => void;
		/** Removing or giving something up. */
		danger?: boolean;
		/** The one in force, in a list that picks a value: ticked and said aloud. */
		selected?: boolean;
		/** A quiet figure at the right (a count). */
		meta?: string | number;
	};

	let {
		label = 'More',
		items,
		icon,
		value,
		align = 'end',
		compact = false
	}: {
		/** Worded trigger text; with `icon`, the accessible name and tooltip instead. */
		label?: string;
		items: Item[];
		/** Icon-only trigger, e.g. "more" for the row-actions dots. */
		icon?: IconName;
		/** A worded trigger that picks a value shows it after the label ("Kind: Manual") and is
		 *  marked as on. Leave empty when nothing is picked. */
		value?: string;
		/** Which edge of the trigger the list lines up with. */
		align?: 'start' | 'end';
		/** A table cell's trigger: shows the value alone (the label stays its spoken name), at the
		 *  select's size, one line cut short with an ellipsis. */
		compact?: boolean;
	} = $props();

	const uid = $props.id();
	let btn = $state<HTMLButtonElement>();
	let list = $state<HTMLElement>();
	let open = $state(false);
	let pos = $state({ top: 0, left: 0, minWidth: 0 });
	// The corner the list springs from: the trigger's edge it lines up with, above or below.
	let origin = $state('top right');
	/** Touch or a narrow window: the list opens as a Sheet. */
	let asSheet = $state(false);
	let sheetOpen = $state(false);
	let sheetList = $state<HTMLElement>();
	const root = () => (asSheet ? sheetList : list);

	onMount(() => {
		const mq = window.matchMedia('(pointer: coarse), (max-width: 639px)');
		const set = () => (asSheet = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	// A list that picks a value keeps a tick column; a list of actions has none.
	const picks = $derived(items.some((i) => i.selected !== undefined));
	// The danger item always closes the list, whatever order a page passes.
	const ordered = $derived([...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)]);

	function place() {
		if (!btn) return;
		const r = btn.getBoundingClientRect();
		const min = Math.max(r.width, 208);
		// The open list's own size (CSS caps it at the window, and it scrolls past that).
		const w = Math.max(min, list?.offsetWidth ?? 0);
		const h = list?.offsetHeight || items.length * 48 + 12;
		const edge = align === 'start' ? r.left : r.right - w;
		const left = Math.min(Math.max(8, edge), window.innerWidth - w - 8);
		// Below the button, else above it, else wherever the whole list stays on the screen.
		const below = r.bottom + 6;
		const above = r.top - 6 - h;
		const top =
			below + h <= window.innerHeight - 8
				? below
				: above >= 8
					? above
					: Math.max(8, window.innerHeight - 8 - h);
		pos = { top, left, minWidth: min };
		origin = `${top < r.top ? 'bottom' : 'top'} ${align === 'start' ? 'left' : 'right'}`;
	}

	function toggle() {
		if (asSheet) {
			sheetOpen = !sheetOpen;
			return;
		}
		if (!list) return;
		if (open) list.hidePopover();
		else {
			// Shown first, so place() can measure it; both happen before the next paint.
			list.showPopover();
			place();
		}
	}

	function focusItem(i: number) {
		const els = root()?.querySelectorAll<HTMLElement>('[role^="menuitem"]');
		if (!els?.length) return;
		els[(i + els.length) % els.length].focus();
	}

	function current(): number {
		const els = Array.from(root()?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
		return els.indexOf(document.activeElement as HTMLElement);
	}

	function onListKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			focusItem(current() + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			focusItem(current() - 1);
		} else if (e.key === 'Home') {
			e.preventDefault();
			focusItem(0);
		} else if (e.key === 'End') {
			e.preventDefault();
			focusItem(-1);
		} else if (e.key === 'Tab' && !asSheet) {
			list?.hidePopover();
		}
	}

	function onBtnKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) toggle();
			queueMicrotask(() => focusItem(e.key === 'ArrowDown' ? 0 : -1));
		}
	}

	function pick(it: Item) {
		list?.hidePopover();
		sheetOpen = false;
		it.onselect?.();
	}
</script>

<svelte:window onresize={() => open && list?.hidePopover()} />

{#snippet body(it: Item)}
	{#if picks}
		<span class="tick" aria-hidden="true">
			{#if it.selected}<Icon name="check" size={16} stroke={2.6} />{/if}
		</span>
	{/if}
	<span class="txt">{it.label}</span>
	{#if it.selected}<span class="visually-hidden">, chosen</span>{/if}
	{#if it.meta !== undefined}<span class="meta">{it.meta}</span>{/if}
{/snippet}

{#snippet trigger()}
	<button
		bind:this={btn}
		type="button"
		class={icon ? 'mi' : 'mb'}
		class:on={!!value}
		class:compact
		aria-label={icon ? label : compact ? `${label}: ${value || 'none'}` : undefined}
		aria-haspopup="menu"
		aria-expanded={open || sheetOpen}
		aria-controls="menu-{uid}"
		onclick={toggle}
		onkeydown={onBtnKey}
	>
		{#if icon}
			<Icon name={icon} size={18} stroke={2.2} />
		{:else}
			<span class="mt">{compact ? value || 'None' : `${label}${value ? `: ${value}` : ''}`}</span>
			<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} stroke={2.4} /></span>
		{/if}
	</button>
{/snippet}

{#if icon}
	<Tooltip text={label}>{@render trigger()}</Tooltip>
{:else}
	{@render trigger()}
{/if}

{#snippet rows(close: () => void)}
	{#each ordered as it (it.label)}
		{#if it.href}
			<a
				role="menuitem"
				class="it"
				class:danger={it.danger}
				href={it.href}
				aria-current={it.selected ? 'true' : undefined}
				data-sveltekit-replacestate
				data-sveltekit-reset="false"
				onclick={close}
			>
				{@render body(it)}
			</a>
		{:else}
			<button
				role="menuitem"
				type="button"
				class="it"
				class:danger={it.danger}
				aria-current={it.selected ? 'true' : undefined}
				onclick={() => pick(it)}
			>
				{@render body(it)}
			</button>
		{/if}
	{/each}
{/snippet}

{#if asSheet}
	<Sheet bind:open={sheetOpen} title={label}>
		<div
			bind:this={sheetList}
			class="sheet-list"
			role="menu"
			aria-label={label}
			tabindex="-1"
			onkeydown={onListKey}
		>
			{@render rows(() => (sheetOpen = false))}
		</div>
	</Sheet>
{/if}

<div
	bind:this={list}
	hidden={asSheet || undefined}
	id="menu-{uid}"
	class="list"
	role="menu"
	aria-label={label}
	tabindex="-1"
	popover="auto"
	style:top="{pos.top}px"
	style:left="{pos.left}px"
	style:min-width="{pos.minWidth}px"
	style:transform-origin={origin}
	onkeydown={onListKey}
	ontoggle={(e) => {
		open = (e as ToggleEvent).newState === 'open';
		if (open) queueMicrotask(() => focusItem(0));
	}}
>
	{@render rows(() => list?.hidePopover())}
</div>

<style>
	.mb {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1h);
		min-height: var(--btn-h);
		max-width: 100%;
		padding: var(--s-1h) var(--s-4);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--btn2-ink);
		box-shadow: var(--btn2-ring), var(--ctl-drop);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--btn-w);
		cursor: pointer;
		transition:
			box-shadow var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	/* On a line of its own it is as wide as its words, like a button, never the whole page. */
	:global(.stack) > .mb {
		align-self: start;
	}
	/* The same key as a secondary Button (DESIGN.md "Controls"); open, it stays pressed in. */
	.mb:hover,
	.mb.on {
		background: color-mix(in srgb, var(--sf2) 55%, var(--sf));
		box-shadow: var(--btn2-ring-hover), var(--ctl-drop);
	}
	.mb.on {
		background: var(--sf2);
	}
	.mb:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.mb:active {
		transform: scale(0.98);
	}
	/* A table cell's trigger: the select's height and size, text set left, one line. */
	.mb.compact {
		max-width: 100%;
		justify-content: space-between;
		padding-inline: var(--s-3) var(--s-2);
		font-size: var(--t-sm);
	}
	.mb.compact .mt {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mi {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	.mi:hover,
	.mi[aria-expanded='true'] {
		background: var(--sf2);
		color: var(--ink);
	}
	.mi:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.mb[aria-expanded='true'] .chev {
		transform: rotate(-90deg);
	}
	.list {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: var(--s-1h);
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		/* As wide as its longest item wherever it stands, so `place` can line it up by its edge. */
		width: max-content;
		max-width: min(calc(100vw - 16px), 24rem);
		max-height: calc(100dvh - var(--s-4));
		overflow: auto;
		overscroll-behavior: contain;
		opacity: 1;
		/* An open menu always takes the pointer: a trigger inside a hover-only toolbar would
		   otherwise hand it `pointer-events: none` once the pointer leaves the row. */
		pointer-events: auto;
		/* Springs open from the trigger's corner (DESIGN.md "Menus and the palette open"):
		   --ease-spring on the scale, a quicker plain fade, a faster exit with no bounce. */
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-2) var(--ease-spring),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.list:not(:popover-open) {
		opacity: 0;
		transform: scale(0.96);
		transition-duration: var(--dur-1);
		transition-timing-function: var(--ease-exit);
	}
	@starting-style {
		.list:popover-open {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	.sheet-list {
		display: grid;
		gap: var(--s-1);
	}
	.it {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: var(--s-1h) var(--s-4);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.tick {
		display: inline-flex;
		flex: none;
		width: 22px;
		color: var(--acc);
	}
	.txt {
		flex: 1;
	}
	.meta {
		margin-left: var(--s-4);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.it:hover,
	.it:focus-visible {
		background: var(--sf2);
	}
	.it:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.it.danger {
		color: var(--bad);
	}
	@media (prefers-reduced-motion: reduce) {
		.list:not(:popover-open) {
			transform: none;
		}
		/* The chevron still points down (it says "opens a list"); it only stops turning. */
		.chev {
			transition: none;
		}
		@starting-style {
			.list:popover-open {
				transform: none;
			}
		}
	}
</style>
