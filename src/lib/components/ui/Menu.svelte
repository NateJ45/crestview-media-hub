<script lang="ts">
	// A worded button ("More") that opens a list of 52px actions. Never icon-only. Arrow keys,
	// Home and End move, Esc closes and returns focus to the button, Tab leaves. The list is a
	// popover (top layer), so no card or panel can clip it.
	import Icon from '../Icon.svelte';

	type Item = {
		label: string;
		href?: string;
		onselect?: () => void;
		/** Removing or giving something up. */
		danger?: boolean;
	};

	let { label = 'More', items }: { label?: string; items: Item[] } = $props();

	const uid = $props.id();
	let btn = $state<HTMLButtonElement>();
	let list = $state<HTMLElement>();
	let open = $state(false);
	let pos = $state({ top: 0, left: 0, minWidth: 0 });

	function place() {
		if (!btn) return;
		const r = btn.getBoundingClientRect();
		const w = Math.max(r.width, 224);
		const h = items.length * 52 + 12;
		const left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
		const below = r.bottom + 6;
		const top = below + h > window.innerHeight && r.top - 6 - h > 0 ? r.top - 6 - h : below;
		pos = { top, left, minWidth: w };
	}

	function toggle() {
		if (!list) return;
		if (open) list.hidePopover();
		else {
			place();
			list.showPopover();
		}
	}

	function focusItem(i: number) {
		const els = list?.querySelectorAll<HTMLElement>('[role="menuitem"]');
		if (!els?.length) return;
		els[(i + els.length) % els.length].focus();
	}

	function current(): number {
		const els = Array.from(list?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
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
		} else if (e.key === 'Tab') {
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
		it.onselect?.();
	}
</script>

<svelte:window onresize={() => open && list?.hidePopover()} />

<button
	bind:this={btn}
	type="button"
	class="mb"
	aria-haspopup="menu"
	aria-expanded={open}
	aria-controls="menu-{uid}"
	onclick={toggle}
	onkeydown={onBtnKey}
>
	<span>{label}</span>
	<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} stroke={2.4} /></span>
</button>

<div
	bind:this={list}
	id="menu-{uid}"
	class="list"
	role="menu"
	aria-label={label}
	tabindex="-1"
	popover="auto"
	style:top="{pos.top}px"
	style:left="{pos.left}px"
	style:min-width="{pos.minWidth}px"
	onkeydown={onListKey}
	ontoggle={(e) => {
		open = (e as ToggleEvent).newState === 'open';
		if (open) queueMicrotask(() => focusItem(0));
	}}
>
	{#each items as it (it.label)}
		{#if it.href}
			<a
				role="menuitem"
				class="it"
				class:danger={it.danger}
				href={it.href}
				onclick={() => list?.hidePopover()}
			>
				{it.label}
			</a>
		{:else}
			<button
				role="menuitem"
				type="button"
				class="it"
				class:danger={it.danger}
				onclick={() => pick(it)}
			>
				{it.label}
			</button>
		{/if}
	{/each}
</div>

<style>
	.mb {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: var(--btn-h);
		padding: 10px var(--s-5);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--acc);
		box-shadow: inset 0 0 0 2px var(--ln2);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 700;
		cursor: pointer;
		transition:
			box-shadow var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.mb:hover {
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.mb:active {
		transform: scale(0.98);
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
		padding: 6px;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		max-width: calc(100vw - 16px);
		overflow: auto;
		opacity: 1;
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out),
			display var(--dur-1) allow-discrete,
			overlay var(--dur-1) allow-discrete;
	}
	.list:not(:popover-open) {
		opacity: 0;
		transform: translateY(-4px);
	}
	@starting-style {
		.list:popover-open {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.it {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 52px;
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 600;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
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
		.list:not(:popover-open),
		.chev {
			transform: none;
		}
	}
</style>
