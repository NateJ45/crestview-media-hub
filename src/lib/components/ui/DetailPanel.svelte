<script lang="ts">
	// A record opened beside its list: from 1024px a panel on the right (about 480px) with the
	// page still visible behind a light veil; below that a bottom sheet with a drag handle. A
	// native modal <dialog>, so focus stays inside, Esc closes and focus returns to what opened
	// it. Closing is always a worded Close button; dragging the handle down and a click on the
	// veil are extras, never the only way (WCAG 2.2 2.5.7).
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';

	let {
		open = $bindable(false),
		title,
		children,
		footer,
		closeLabel = 'Close'
	}: {
		open?: boolean;
		title: string;
		children: Snippet;
		footer?: Snippet;
		closeLabel?: string;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let dragY = $state(0);
	let dragging = $state(false);
	let startY = 0;

	function grab(e: PointerEvent) {
		dragging = true;
		startY = e.clientY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function drag(e: PointerEvent) {
		if (dragging) dragY = Math.max(0, e.clientY - startY);
	}
	function drop() {
		if (!dragging) return;
		dragging = false;
		if (dragY > 90) open = false;
		dragY = 0;
	}
	const id = `dp-${Math.random().toString(36).slice(2, 8)}`;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	class="dp"
	aria-labelledby="{id}-h"
	onclose={() => (open = false)}
	onclick={(e) => {
		if (e.target === dialog) open = false;
	}}
	style:transform={dragY ? `translateY(${dragY}px)` : undefined}
	style:transition={dragging ? 'none' : undefined}
>
	<div class="in">
		<div
			class="grab"
			role="presentation"
			onpointerdown={grab}
			onpointermove={drag}
			onpointerup={drop}
			onpointercancel={drop}
		>
			<span></span>
		</div>
		<header class="head">
			<h2 id="{id}-h">{title}</h2>
			<Button variant="quiet" icon="close" onclick={() => (open = false)}>{closeLabel}</Button>
		</header>
		<div class="body">{@render children()}</div>
		{#if footer}<div class="foot">{@render footer()}</div>{/if}
	</div>
</dialog>

<style>
	.dp {
		margin: 0;
		padding: 0;
		border: 0;
		width: 100%;
		max-width: 100%;
		margin-top: auto;
		max-height: 90dvh;
		border-radius: var(--r-panel) var(--r-panel) 0 0;
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		transform: translateY(0);
		transition:
			transform var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.dp:not([open]) {
		transform: translateY(100%);
	}
	@starting-style {
		.dp[open] {
			transform: translateY(100%);
		}
	}
	.dp::backdrop {
		background: var(--scrim);
		opacity: 1;
		transition:
			opacity var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.dp:not([open])::backdrop {
		opacity: 0;
	}
	@starting-style {
		.dp[open]::backdrop {
			opacity: 0;
		}
	}
	.in {
		display: flex;
		flex-direction: column;
		max-height: 90dvh;
		padding-bottom: env(safe-area-inset-bottom);
	}
	.grab {
		display: flex;
		justify-content: center;
		padding: var(--s-2) 0 0;
		touch-action: none;
		cursor: grab;
	}
	.grab span {
		width: 2.5rem;
		height: 4px;
		border-radius: var(--r-pill);
		background: var(--ln2);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: var(--s-1) var(--s-2) var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.body {
		flex: 1;
		overflow-y: auto;
		padding: var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.foot {
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
		background: var(--sf2);
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	@media (min-width: 1024px) {
		.dp {
			margin: 0 0 0 auto;
			width: min(480px, 100%);
			height: 100dvh;
			max-height: 100dvh;
			border-radius: var(--r-panel) 0 0 var(--r-panel);
		}
		.in {
			height: 100%;
			max-height: none;
		}
		.grab {
			display: none;
		}
		.dp:not([open]) {
			transform: translateX(100%);
		}
		@starting-style {
			.dp[open] {
				transform: translateX(100%);
			}
		}
		/* The page stays readable behind the panel. */
		.dp::backdrop {
			background: color-mix(in srgb, var(--scrim) 35%, transparent);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.dp:not([open]) {
			transform: none;
			opacity: 0;
		}
		@starting-style {
			.dp[open] {
				transform: none;
				opacity: 0;
			}
		}
	}
</style>
