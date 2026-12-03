<script lang="ts">
	// A native <dialog>: a bottom sheet on phones, a centred dialog from 1024px. It slides
	// up (phones) or rises and fades (wide) and the backdrop fades. On phones the handle can
	// be dragged down to close, but there is always a Close button and Esc works: never
	// swipe-only. showModal keeps focus inside and puts it in the top layer, so no
	// view-transition-name or z-index on the page can hide it.
	// side="right": from 1024px a full-height drawer that slides in from the right (Page
	// details in the guide editor); phones still get the bottom sheet.
	// `from`: the row or card that opened it. The sheet then grows out of it and shrinks back
	// into it on close (Esc, Close, the backdrop or a drag) as one View Transition (`morphOpen`,
	// DESIGN.md "Card opens into its page"); its own slide is off for that one change.
	import { untrack, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { morphOpen } from '#lib/motion.js';

	let {
		open = $bindable(false),
		title,
		children,
		footer,
		side = 'center',
		from = null
	}: {
		open?: boolean;
		title: string;
		children: Snippet;
		footer?: Snippet;
		side?: 'center' | 'right';
		/** The element it opened from: it grows out of it and shrinks back into it. */
		from?: HTMLElement | null;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let dragY = $state(0);
	let startY: number | null = null;
	const id = `sheet-${Math.random().toString(36).slice(2, 8)}`;

	$effect(() => {
		const d = dialog;
		if (!d) return;
		if (open && !d.open) untrack(() => morph(d, () => d.showModal(), false));
		if (!open && d.open) untrack(() => morph(d, () => d.close(), true));
	});
	function morph(d: HTMLDialogElement, change: () => void, closing: boolean) {
		if (!from?.isConnected || dragY > 0) return change();
		// Set on the element itself (not a class), so the slide is off before the snapshot.
		d.dataset.morph = '';
		void morphOpen(from, change, () => d, closing).finally(() => delete d.dataset.morph);
	}

	function down(e: PointerEvent) {
		startY = e.clientY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		if (startY !== null) dragY = Math.max(0, e.clientY - startY);
	}
	function up() {
		if (startY === null) return;
		startY = null;
		if (dragY > 90) open = false;
		dragY = 0;
	}
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	class:right={side === 'right'}
	class:dragging={dragY > 0}
	aria-labelledby="{id}-h"
	style:--drag="{dragY}px"
	onclose={() => (open = false)}
	oncancel={(e) => {
		// Esc closes through `open`, so a sheet with `from` shrinks back into it.
		if (!from) return;
		e.preventDefault();
		open = false;
	}}
	onclick={(e) => {
		if (e.target === dialog) open = false;
	}}
>
	<div class="in">
		<div
			class="grab"
			role="presentation"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
		>
			<span aria-hidden="true"></span>
		</div>
		<header class="head">
			<h2 id="{id}-h">{title}</h2>
			<button class="x" type="button" onclick={() => (open = false)}>
				<span class="visually-hidden">Close</span>
				<Icon name="plus" size={22} />
			</button>
		</header>
		<div class="body">{@render children()}</div>
		{#if footer}<div class="foot">{@render footer()}</div>{/if}
	</div>
</dialog>

<style>
	.sheet {
		margin: auto auto 0;
		width: 100%;
		max-width: 100%;
		max-height: 92dvh;
		padding: 0;
		border: 0;
		border-radius: var(--r-xl) var(--r-xl) 0 0;
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		transform: translateY(var(--drag, 0px));
		transition:
			transform var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.sheet.dragging,
	/* Set from script during a morph (`from`): global, so Svelte keeps the selector. */
	.sheet:global([data-morph]),
	.sheet:global([data-morph])::backdrop {
		transition: none;
	}
	.sheet:not([open]) {
		transform: translateY(100%);
	}
	@starting-style {
		.sheet[open] {
			transform: translateY(100%);
		}
	}
	.sheet::backdrop {
		background: var(--scrim);
		opacity: 1;
		transition:
			opacity var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.sheet:not([open])::backdrop {
		opacity: 0;
	}
	@starting-style {
		.sheet[open]::backdrop {
			opacity: 0;
		}
	}
	.in {
		display: flex;
		flex-direction: column;
		max-height: 92dvh;
		padding-bottom: env(safe-area-inset-bottom);
	}
	.grab {
		display: flex;
		justify-content: center;
		padding: var(--s-2h) 0 var(--s-1);
		cursor: grab;
		touch-action: none;
	}
	.grab span {
		width: 44px;
		height: 5px;
		border-radius: var(--r-pill);
		background: var(--ln2);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-5);
	}
	h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.x {
		width: var(--tap);
		height: var(--tap);
		flex-shrink: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.x :global(svg) {
		transform: rotate(45deg);
	}
	.body {
		overflow-y: auto;
		padding: var(--s-2) var(--s-5) var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.foot {
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	@media (min-width: 1024px) {
		.sheet {
			margin: auto;
			width: min(36rem, calc(100% - 48px));
			border-radius: var(--r-lg);
			transform: none;
			opacity: 1;
			transition:
				transform var(--dur-3) var(--ease-out),
				opacity var(--dur-2) var(--ease-out),
				display var(--dur-3) allow-discrete,
				overlay var(--dur-3) allow-discrete;
		}
		.sheet:not([open]) {
			transform: translateY(8px) scale(0.98);
			opacity: 0;
		}
		@starting-style {
			.sheet[open] {
				transform: translateY(8px) scale(0.98);
				opacity: 0;
			}
		}
		.grab {
			display: none;
		}
		.head {
			padding-top: var(--s-4);
		}
		.sheet.right {
			margin: 0 0 0 auto;
			width: min(32rem, 100%);
			height: 100dvh;
			max-height: 100dvh;
			border-radius: var(--r-lg) 0 0 var(--r-lg);
		}
		.sheet.right .in {
			height: 100%;
			max-height: 100dvh;
		}
		.sheet.right .body {
			flex: 1;
		}
		.sheet.right:not([open]) {
			transform: translateX(100%);
			opacity: 1;
		}
		@starting-style {
			.sheet.right[open] {
				transform: translateX(100%);
				opacity: 1;
			}
		}
	}
	@media (min-width: 1024px) and (prefers-reduced-motion: reduce) {
		.sheet.right:not([open]) {
			transform: none;
			opacity: 0;
		}
		@starting-style {
			.sheet.right[open] {
				transform: none;
				opacity: 0;
			}
		}
	}
</style>
