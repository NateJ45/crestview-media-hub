<script lang="ts">
	// The one sheet, dialog and drawer (DESIGN.md "Phone kit", "One bottom sheet"). A native
	// <dialog>: a bottom sheet below 1024px, a centred dialog from 1024px. It slides up (phones)
	// or rises and fades (wide) and the backdrop fades. On phones the handle can be dragged down
	// to close, but there is always a Close button and Esc works: never swipe-only. showModal
	// keeps focus inside and puts it in the top layer, so no view-transition-name or z-index on
	// the page can hide it.
	// side="right": from 1024px a full-height drawer that slides in from the right (a record
	// beside its list, page details, filters); phones still get the bottom sheet. veil="light"
	// keeps the page behind a drawer readable.
	// `from`: the row or card that opened it. The sheet then grows out of it and shrinks back
	// into it on close (Esc, Close, the backdrop or a drag) as one View Transition (`morphOpen`,
	// DESIGN.md "Card opens into its page"); its own slide is off for that one change.
	// `dirty`: the form inside has unsaved changes. The backdrop, a drag, Esc and Close then ask
	// first, in the footer itself ("Discard changes?"), never in a second overlay. Setting
	// `open = false` from the page (after a save) still closes at once.
	import { untrack, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import Button from './Button.svelte';
	import { morphOpen } from '#lib/motion.js';

	let {
		open = $bindable(false),
		title,
		subtitle,
		children,
		footer,
		chips,
		side = 'center',
		size = 'auto',
		width = 'default',
		veil = 'dim',
		dirty = false,
		ondiscard,
		closeLabel,
		note,
		from = null
	}: {
		/** One quiet line in the footer beside the buttons: where the form stands ("2 changes not
		 * saved yet") or why the button is off ("Change something first."). */
		note?: string;
		open?: boolean;
		title: string;
		/** One quiet line under the title. Title, subtitle and body may change while it is open. */
		subtitle?: string;
		children: Snippet;
		/** Pinned at the foot under a hairline: one button full width, two side by side. */
		footer?: Snippet;
		/** Pinned under the title, above the scrolling body (a `ChipRow`). */
		chips?: Snippet;
		side?: 'center' | 'right';
		/** Phones: `auto` grows with its content up to 92dvh; `tall` is always 92dvh (long forms);
		 * `full` fills the screen, with its Close button (a tool of the frame). */
		size?: 'auto' | 'tall' | 'full';
		/** The centred dialog from 1024px: 36rem, or `narrow` 26rem (a confirm). */
		width?: 'default' | 'narrow';
		/** `light`: the page stays readable behind a right drawer. */
		veil?: 'dim' | 'light';
		/** Unsaved changes: closing asks "Discard changes?" in the footer first. */
		dirty?: boolean;
		/** Called when the person chooses Discard (reset the form here). */
		ondiscard?: () => void;
		/** A worded close button ("Close", "Done") instead of the round one. */
		closeLabel?: string;
		/** The element it opened from: it grows out of it and shrinks back into it. */
		from?: HTMLElement | null;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let keep = $state<HTMLDivElement>();
	let dragY = $state(0);
	let startY: number | null = null;
	/** The "Discard changes?" prompt is showing in the footer. */
	let asking = $state(false);
	const id = `sheet-${Math.random().toString(36).slice(2, 8)}`;

	$effect(() => {
		const d = dialog;
		if (!d) return;
		if (open && !d.open) untrack(() => morph(d, () => show(d), false));
		if (!open && d.open) untrack(() => morph(d, () => d.close(), true));
		if (!open) asking = false;
	});
	// showModal focuses the first control, which is Close. A sheet that opens to be typed in marks
	// its field `data-autofocus`; without it, the first space typed pressed Close.
	function show(d: HTMLDialogElement) {
		d.showModal();
		d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
	}
	function morph(d: HTMLDialogElement, change: () => void, closing: boolean) {
		if (!from?.isConnected || dragY > 0) return change();
		// Set on the element itself (not a class), so the slide is off before the snapshot.
		d.dataset.morph = '';
		void morphOpen(from, change, () => d, closing).finally(() => delete d.dataset.morph);
	}

	/** Every way out a person has (Close, Esc, the backdrop, a drag) comes through here. */
	function leave() {
		if (dirty) {
			asking = true;
			return;
		}
		open = false;
	}
	function discard() {
		asking = false;
		ondiscard?.();
		open = false;
	}
	// The prompt takes focus on its safe answer, so Enter keeps the work.
	$effect(() => {
		if (asking) keep?.querySelector<HTMLElement>('button')?.focus();
	});
	// Nothing left to lose (saved while the prompt was up): the prompt goes.
	$effect(() => {
		if (!dirty) asking = false;
	});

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
		const far = dragY > 90;
		dragY = 0;
		if (far) leave();
	}

	// While open: the footer stays above the on-screen keyboard (the dialog is lifted by the
	// part of the window the keyboard covers), and the page behind is put back where it was
	// on close, because a focused field can scroll it.
	$effect(() => {
		const d = dialog;
		if (!open || !d) return;
		const y = window.scrollY;
		const vv = window.visualViewport;
		const fit = () => {
			const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
			d.style.setProperty('--kb', `${Math.round(kb)}px`);
		};
		fit();
		vv?.addEventListener('resize', fit);
		vv?.addEventListener('scroll', fit);
		return () => {
			vv?.removeEventListener('resize', fit);
			vv?.removeEventListener('scroll', fit);
			d.style.removeProperty('--kb');
			if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' });
		};
	});
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	class:right={side === 'right'}
	class:tall={size === 'tall'}
	class:full={size === 'full'}
	class:narrow={width === 'narrow'}
	class:light={veil === 'light'}
	class:dragging={dragY > 0}
	aria-labelledby="{id}-h"
	aria-describedby={subtitle ? `${id}-s` : undefined}
	style:--drag="{dragY}px"
	onclose={() => (open = false)}
	oncancel={(e) => {
		// Esc closes through `open`, so a sheet with `from` shrinks back into it, and a dirty
		// one asks first.
		if (!from && !dirty) return;
		e.preventDefault();
		leave();
	}}
	onclick={(e) => {
		if (e.target === dialog) leave();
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
			<div class="titles">
				<h2 id="{id}-h">{title}</h2>
				{#if subtitle}<p class="sub" id="{id}-s">{subtitle}</p>{/if}
			</div>
			{#if closeLabel}
				<Button variant="quiet" icon="close" onclick={leave}>{closeLabel}</Button>
			{:else}
				<button class="x" type="button" title="Close" onclick={leave}>
					<span class="visually-hidden">Close</span>
					<Icon name="close" size={20} />
				</button>
			{/if}
		</header>
		{#if chips}<div class="chips">{@render chips()}</div>{/if}
		<div class="body">{@render children()}</div>
		{#if asking}
			<div class="foot ask" role="alertdialog" aria-labelledby="{id}-q" bind:this={keep}>
				<p class="q" id="{id}-q">Discard changes?</p>
				<Button variant="secondary" size="lg" onclick={() => (asking = false)}>Keep editing</Button>
				<Button variant="danger" size="lg" onclick={discard}>Discard</Button>
			</div>
		{:else if footer}
			<div class="foot">
				{#if note}<p class="note" aria-live="polite">{note}</p>{/if}
				{@render footer()}
			</div>
		{/if}
	</div>
</dialog>

<style>
	.sheet {
		margin: auto auto var(--kb, 0px);
		width: 100%;
		max-width: 100%;
		max-height: calc(92dvh - var(--kb, 0px));
		padding: 0;
		border: 0;
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		transform: translateY(var(--drag, 0px));
		transition:
			transform var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.sheet.tall {
		height: calc(92dvh - var(--kb, 0px));
	}
	@media (max-width: 1023.98px) {
		.sheet.full {
			height: calc(100dvh - var(--kb, 0px));
			max-height: none;
			border-radius: 0;
		}
		.sheet.full .in {
			max-height: none;
			padding-top: env(safe-area-inset-top);
		}
		.sheet.full .grab {
			display: none;
		}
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
		height: 100%;
		max-height: calc(92dvh - var(--kb, 0px));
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
		width: var(--tap);
		height: var(--s-1);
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
	.titles {
		min-width: 0;
	}
	h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.sub {
		margin: var(--s-h) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.x {
		width: var(--tap);
		height: var(--tap);
		flex-shrink: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		display: grid;
		place-items: center;
		cursor: pointer;
		font: inherit; /* a bare button falls back to the system font */
	}
	@media (hover: hover) {
		.x:hover {
			background: var(--sf2);
			color: var(--ink);
		}
	}
	.x:focus-visible {
		outline-offset: 0;
	}
	.note {
		flex: 1 0 100%;
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--ink2);
	}
	.chips {
		flex: none;
		padding: 0 var(--s-5) var(--s-2);
		min-width: 0;
	}
	.body {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-2) var(--s-5) var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.foot {
		flex: none;
		padding: var(--s-3) var(--s-5);
		border-top: 1px solid var(--ln);
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}
	/* A footer snippet that drew nothing (an action only some readers have) takes no room. */
	.foot:not(:has(*)) {
		display: none;
	}
	/* Phones: one button fills the width, two share it equally; when both labels cannot sit on
	   one line they stack, and the last one (the primary) ends at the bottom, by the thumb. */
	@media (max-width: 1023.98px) {
		.foot > :global(.btn),
		.foot > :global(form) {
			flex: 1 1 0;
			min-width: max-content;
		}
		.foot > :global(form) > :global(.btn) {
			width: 100%;
		}
	}
	.ask {
		align-items: center;
	}
	.q {
		flex: 1 0 100%;
		margin: 0;
		font-weight: var(--w-semi);
	}
	@media (prefers-reduced-motion: reduce) {
		.sheet:not([open]) {
			transform: none;
			opacity: 0;
		}
		@starting-style {
			.sheet[open] {
				transform: none;
				opacity: 0;
			}
		}
		.sheet {
			transition:
				opacity var(--dur-2) linear,
				display var(--dur-2) allow-discrete,
				overlay var(--dur-2) allow-discrete;
		}
	}
	@media (min-width: 1024px) {
		.sheet {
			margin: auto;
			width: min(36rem, calc(100% - var(--s-12)));
			max-height: 92dvh;
			border-radius: var(--r-lg);
			transform: none;
			opacity: 1;
			transition:
				transform var(--dur-3) var(--ease-out),
				opacity var(--dur-2) var(--ease-out),
				display var(--dur-3) allow-discrete,
				overlay var(--dur-3) allow-discrete;
		}
		.sheet.tall {
			height: auto;
		}
		.sheet.narrow {
			width: min(26rem, calc(100% - var(--s-12)));
		}
		.in {
			max-height: 92dvh;
		}
		.sheet:not([open]) {
			transform: translateY(var(--s-2)) scale(0.98);
			opacity: 0;
		}
		@starting-style {
			.sheet[open] {
				transform: translateY(var(--s-2)) scale(0.98);
				opacity: 0;
			}
		}
		.grab {
			display: none;
		}
		.head {
			padding-top: var(--s-4);
		}
		.foot {
			justify-content: flex-end;
		}
		.q {
			flex: 1 1 auto;
		}
		.foot {
			align-items: center;
		}
		.note {
			flex: 1 1 auto;
			min-width: 0;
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
		.sheet.right .foot {
			justify-content: flex-end;
		}
		.sheet.right.light::backdrop {
			background: color-mix(in srgb, var(--scrim) 35%, transparent);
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
		.sheet:not([open]),
		.sheet.right:not([open]) {
			transform: none;
			opacity: 0;
		}
		@starting-style {
			.sheet[open],
			.sheet.right[open] {
				transform: none;
				opacity: 0;
			}
		}
	}
</style>
