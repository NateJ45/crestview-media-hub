<script lang="ts">
	// A short name for a control, shown on mouse hover and on keyboard focus. Esc dismisses.
	// Never the only place information lives: the wrapped control keeps its own accessible name
	// (IconButton sets aria-label, so the bubble is not announced twice), and touch screens never
	// show this. The bubble is a
	// popover (top layer), so a table or card can never clip it.
	import type { Snippet } from 'svelte';

	let { text, children }: { text: string; children: Snippet } = $props();

	const uid = $props.id();
	let host = $state<HTMLElement>();
	let tip = $state<HTMLElement>();
	let pos = $state({ top: 0, left: 0 });
	let timer: ReturnType<typeof setTimeout> | undefined;

	function show() {
		if (!host || !tip) return;
		const r = host.getBoundingClientRect();
		const w = Math.min(tip.offsetWidth || 160, window.innerWidth - 16);
		const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
		const above = r.top - 36 > 0;
		pos = { left, top: above ? r.top - 34 : r.bottom + 6 };
		// A menu closing hands focus back while its own popover is still mid-toggle: the browser
		// refuses a second show then. The tip simply waits for the next hover or focus.
		try {
			if (!tip.matches(':popover-open')) tip.showPopover();
		} catch {
			/* another popover is being shown */
		}
	}
	function hide() {
		clearTimeout(timer);
		if (tip?.matches(':popover-open')) tip.hidePopover();
	}
	function onEnter(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(timer);
		timer = setTimeout(show, 350);
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') hide();
	}
</script>

<span
	bind:this={host}
	class="host"
	onpointerenter={onEnter}
	onpointerleave={hide}
	onpointerdown={hide}
	onfocusin={show}
	onfocusout={hide}
	onkeydown={onKey}
	role="presentation"
>
	{@render children()}
</span>
<span
	bind:this={tip}
	id="tt-{uid}"
	class="tip"
	role="tooltip"
	popover="manual"
	style:top="{pos.top}px"
	style:left="{pos.left}px"
>
	{text}
</span>

<style>
	.host {
		display: inline-flex;
	}
	.tip {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: var(--s-1h) var(--s-2h);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--ink);
		color: var(--bg);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		white-space: nowrap;
		pointer-events: none;
		opacity: 1;
		transition:
			opacity var(--dur-1) var(--ease-out),
			display var(--dur-1) allow-discrete,
			overlay var(--dur-1) allow-discrete;
	}
	.tip:not(:popover-open) {
		opacity: 0;
	}
	@starting-style {
		.tip:popover-open {
			opacity: 0;
		}
	}
</style>
