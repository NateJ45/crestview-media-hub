<script lang="ts">
	// The bigger view of a picture: a native dialog with Previous, Next, Close, the arrow keys,
	// Home and End and a swipe, and a counter with the caption. The same behaviour as the gallery
	// block's, kept as one part for the Creative page's selected work (public lift step 10).
	// Focus goes back to what opened it. Escape is the dialog's own.
	import { tick } from 'svelte';
	import { keyStep, stepIndex, swipeStep } from '#lib/blocks/gallery.js';
	import Icon from '#lib/components/Icon.svelte';
	import { photoSrc, photoSrcset, type Photo } from '#lib/content/photos.js';

	type Entry = { photo: Photo; caption: string; when?: string };
	let { list, label }: { list: Entry[]; label: string } = $props();

	let dialog = $state<HTMLDialogElement>();
	let at = $state(0);
	let opener: HTMLElement | null = null;
	let touchStart: { x: number; y: number } | null = null;
	const shown = $derived(list[at]);

	export async function open(index: number, el: HTMLElement) {
		if (index < 0 || index >= list.length) return;
		opener = el;
		at = index;
		await tick();
		dialog?.showModal();
	}
	const go = (by: -1 | 1) => (at = stepIndex(at, by, list.length));
	const close = () => dialog?.close();
	function onKey(e: KeyboardEvent) {
		const next = keyStep(e.key, at, list.length);
		if (next === null) return;
		e.preventDefault();
		at = next;
	}
	function onClosed() {
		if (opener?.isConnected) opener.focus({ preventScroll: true });
	}
	function touchEnd(e: TouchEvent) {
		const t = e.changedTouches[0];
		if (!touchStart || !t) return;
		const by = swipeStep(t.clientX - touchStart.x, t.clientY - touchStart.y);
		touchStart = null;
		if (by) go(by);
	}
</script>

<dialog
	bind:this={dialog}
	class="lightbox"
	aria-label="{label}: picture {at + 1} of {list.length}"
	onkeydown={onKey}
	onclose={onClosed}
	onclick={(e) => {
		if (e.target === dialog) close();
	}}
>
	{#if shown}
		<div
			class="stage"
			role="presentation"
			ontouchstart={(e) => (touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
			ontouchend={touchEnd}
		>
			<img
				class="big"
				src={photoSrc(shown.photo, 2400)}
				srcset={photoSrcset(shown.photo)}
				sizes="100vw"
				alt={shown.photo.alt}
				width={shown.photo.width}
				height={shown.photo.height}
				decoding="async"
			/>
		</div>
		<p class="cap">
			<span class="cap-n">
				{String(at + 1).padStart(2, '0')} / {String(list.length).padStart(2, '0')}
			</span>
			{shown.caption}{#if shown.when}<span class="cap-w">, {shown.when}</span>{/if}
		</p>
		<button type="button" class="lb close" aria-label="Close" onclick={close}>
			<Icon name="close" size={22} stroke={2.2} />
		</button>
		{#if list.length > 1}
			<button type="button" class="lb prev" aria-label="Previous picture" onclick={() => go(-1)}>
				<Icon name="arrow-left" size={22} stroke={2.2} />
			</button>
			<button type="button" class="lb next" aria-label="Next picture" onclick={() => go(1)}>
				<Icon name="arrow-right" size={22} stroke={2.2} />
			</button>
		{/if}
	{/if}
</dialog>

<style>
	.lightbox {
		--lb-ink: #0c1018; /* raw-ok: the lightbox backdrop is always near-black, in both themes */
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--lb-ink);
		color: var(--white);
		overflow: hidden;
		opacity: 1;
		transform: translateY(0);
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.lightbox:not([open]) {
		opacity: 0;
		transform: translateY(8px);
	}
	@starting-style {
		.lightbox[open] {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	.lightbox[open] {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
	}
	.stage {
		display: grid;
		place-items: center;
		min-height: 0;
		padding: var(--s-16) var(--s-3) var(--s-2);
		touch-action: pan-y;
	}
	.big {
		max-width: 100%;
		max-height: calc(100dvh - 150px); /* raw-ok: leaves room for the caption and the bar */
		width: auto;
		height: auto;
		object-fit: contain;
		border-radius: var(--r-sm);
	}
	.cap {
		margin: 0;
		padding: var(--s-1) var(--s-16) var(--s-5);
		text-align: center;
		font-size: var(--t-sm);
		color: color-mix(in srgb, var(--white) 86%, transparent);
	}
	.cap-n {
		margin-right: var(--s-2);
		color: color-mix(in srgb, var(--white) 62%, transparent);
		font-variant-numeric: tabular-nums;
	}
	.lb {
		position: absolute;
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid color-mix(in srgb, var(--white) 30%, transparent);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--lb-ink) 70%, transparent);
		color: var(--white);
		cursor: pointer;
		transition: transform var(--dur-1) ease-out;
	}
	.lb:active {
		transform: scale(0.96);
	}
	.lb:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 2px;
	}
	.close {
		top: var(--s-2h);
		right: var(--s-2h);
	}
	.prev,
	.next {
		bottom: var(--s-3);
	}
	.prev {
		left: var(--s-2h);
	}
	.next {
		right: var(--s-2h);
	}
	@media (min-width: 1024px) {
		.prev,
		.next {
			top: 50%;
			bottom: auto;
			margin-top: calc(-1 * var(--s-6));
		}
		.prev {
			left: var(--s-5);
		}
		.next {
			right: var(--s-5);
		}
		.stage {
			padding: var(--s-16) calc(var(--s-12) * 2) var(--s-2);
		}
		.big {
			max-height: calc(100dvh - 160px); /* raw-ok: leaves room for the caption */
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.lightbox,
		.lb {
			transition: none;
		}
	}
</style>
