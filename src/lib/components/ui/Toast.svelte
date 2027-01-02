<script lang="ts">
	// The toast stack, drawn once in the root layout (docs/DESIGN.md "Feedback"). Two live
	// regions that exist from the first paint so screen readers hear what lands in them: a
	// polite `status` for "Saved" and "Moved", an `alert` for errors. Bottom right from 1024px;
	// on phones bottom centre, above the tab bar. Hover or focus pauses the 5 s clock.
	import { isUndoShortcut, toast, type ToastItem } from '#lib/toast.svelte.js';
	import { toastHost } from '#lib/toast-host.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { cubicOut } from 'svelte/easing';
	import type { TransitionConfig } from 'svelte/transition';
	import Icon from '../Icon.svelte';

	const calm = $derived(toast.items.filter((t) => t.tone !== 'error'));
	const errors = $derived(toast.items.filter((t) => t.tone === 'error'));

	// In: a 10px rise and fade (200ms). Out: a fade (120ms). Reduced motion: fades only.
	function pop(_n: Element, { out = false } = {}): TransitionConfig {
		const still = prefersReducedMotion();
		return {
			duration: out ? 120 : 200,
			easing: cubicOut,
			css: (t) =>
				still || out ? `opacity: ${t}` : `opacity: ${t}; transform: translateY(${(1 - t) * 10}px)`
		};
	}

	const icons = { ok: 'check', error: 'alert', info: 'info' } as const;

	function leave(e: FocusEvent, id: number) {
		const to = e.relatedTarget as Node | null;
		if (!to || !(e.currentTarget as HTMLElement).contains(to)) toast.resume(id);
	}

	// Undo without the long Tab trip (WCAG 2.2.1, DESIGN.md "Feedback"): Ctrl+Z / Cmd+Z runs
	// the newest Undo while one shows and focus is outside a text field.
	const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
	const keyWords = mac ? 'Command Z' : 'Control Z';
	const keyShort = mac ? '⌘Z' : 'Ctrl Z';
	// A phone has no Ctrl Z: its screen reader is not told about a shortcut it cannot press.
	const touchOnly =
		typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;

	function onkeydown(e: KeyboardEvent) {
		toast.lastInput = 'keyboard';
		if (!isUndoShortcut(e, document.activeElement as HTMLElement | null)) return;
		if (toast.undoNewest()) e.preventDefault();
	}
</script>

<svelte:window
	{onkeydown}
	onpointerdown={(e) => {
		// A synthetic click from Enter or Space reports pointerType "".
		if (e.pointerType) toast.lastInput = 'pointer';
	}}
/>

{#snippet one(t: ToastItem)}
	<!-- Hover only pauses the clock; focus does the same for keyboards. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="toast {t.tone}"
		in:pop
		out:pop={{ out: true }}
		onpointerenter={() => toast.pause(t.id)}
		onpointerleave={() => toast.resume(t.id)}
		onfocusin={() => toast.pause(t.id)}
		onfocusout={(e) => leave(e, t.id)}
	>
		<span class="ic" aria-hidden="true"><Icon name={icons[t.tone]} size={18} stroke={2.4} /></span>
		<div class="said">
			<p class="msg">
				{t.message}{#if t.undo && !touchOnly}<span class="visually-hidden">
						Press {keyWords} to {t.undoLabel.toLowerCase()}.
					</span>{/if}
			</p>
			{#if t.undo}
				<button
					type="button"
					class="act"
					aria-busy={t.busy || undefined}
					aria-keyshortcuts={mac ? 'Meta+Z' : 'Control+Z'}
					disabled={t.busy}
					onclick={() => toast.undo(t.id)}
				>
					{t.busy ? 'Undoing...' : t.undoLabel}
					{#if t.keyboard && !t.busy}<kbd aria-hidden="true">{keyShort}</kbd>{/if}
				</button>
			{/if}
			{#if t.link}
				{@const go = t.link}
				<button
					type="button"
					class="act"
					onclick={() => {
						go.onclick();
						toast.dismiss(t.id);
					}}
				>
					{go.label}
				</button>
			{/if}
		</div>
		<button type="button" class="x" aria-label="Close" onclick={() => toast.dismiss(t.id)}>
			<Icon name="close" size={16} stroke={2.4} />
		</button>
		<!-- The time left, as a thin bar that drains (stops while hovered or focused). -->
		{#if t.undo && t.duration > 0}
			<span class="drain" style:animation-duration="{t.duration}ms" aria-hidden="true"></span>
		{/if}
	</div>
{/snippet}

<div class="stack" use:toastHost={toast.items.length}>
	<div class="region" role="status" aria-live="polite">
		{#each calm as t (t.id)}{@render one(t)}{/each}
	</div>
	<div class="region" role="alert">
		{#each errors as t (t.id)}{@render one(t)}{/each}
	</div>
</div>

<style>
	.stack {
		position: fixed;
		z-index: var(--z-toast);
		left: 50%;
		bottom: calc(var(--above-bar) + var(--s-2));
		transform: translateX(-50%);
		width: min(440px, calc(100vw - 24px));
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		pointer-events: none;
	}
	/* Raised over an open sheet (toast-host): undo the browser's popover box. On a phone the sheet
	   fills the bottom, so the toast goes to the top and never sits over the sheet's own buttons
	   ("One overlay at a time", DESIGN.md). */
	.stack:popover-open {
		inset: calc(env(safe-area-inset-top, 0px) + var(--s-2)) auto auto 50%;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		overflow: visible;
	}
	.region {
		display: contents;
	}
	@media (min-width: 1024px) {
		.stack {
			left: auto;
			right: calc(var(--frame) + var(--gutter));
			bottom: calc(
				var(--frame) + var(--gutter) + var(--strip-clear, 0px) + var(--action-foot, 0px)
			);
			transform: none;
			width: 400px;
		}
		.stack:popover-open {
			top: auto;
			left: auto;
			right: calc(var(--frame) + var(--gutter));
			bottom: calc(var(--frame) + var(--gutter));
		}
	}
	.toast {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 52px;
		padding: var(--s-1h) var(--s-1h) var(--s-1h) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		font-size: var(--t-base);
	}
	.drain {
		position: absolute;
		inset: auto 0 0 0;
		height: 3px;
		background: var(--acc);
		opacity: 0.55;
		transform-origin: left center;
		animation: drain linear forwards;
	}
	.toast:hover .drain,
	.toast:focus-within .drain {
		animation-play-state: paused;
	}
	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}
	.toast.error {
		/* The tint is see-through in the hub look: it goes over the solid card, never over the page. */
		background: linear-gradient(var(--badbg), var(--badbg)) var(--sf);
		color: var(--badink);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			inset 0 0 0 2px color-mix(in srgb, var(--bad) 40%, transparent),
			var(--e-3);
	}
	.ic {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--acc);
	}
	.ok .ic {
		color: var(--ok);
	}
	.error .ic {
		color: var(--bad);
	}
	/* A long button ("Put Robin T on the schedule") drops under the words, which keep their width. */
	.said {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		column-gap: var(--s-2);
	}
	.msg {
		flex: 1 1 11rem;
		min-width: 0;
		margin: 0;
		padding-block: var(--s-1h);
		line-height: var(--lh-snug);
	}
	.act,
	.x {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--btn-h);
		border: 0;
		border-radius: var(--r-btn);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.act {
		gap: var(--s-2);
		padding-inline: var(--s-3);
	}
	kbd {
		padding: 1px var(--s-1h);
		border-radius: var(--r-sm, 4px);
		box-shadow: inset 0 0 0 var(--ring-w-1) currentColor;
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.x {
		width: var(--btn-h);
		color: inherit;
	}
	.act:hover,
	.x:hover {
		background: var(--accbg);
	}
	.act:active,
	.x:active {
		transform: scale(0.97);
	}
	.act:disabled {
		cursor: progress;
		opacity: 0.7;
	}
	.error .act {
		color: inherit;
		text-decoration: underline;
	}
	@media (prefers-reduced-motion: reduce) {
		.act:active,
		.x:active {
			transform: none;
		}
	}
</style>
