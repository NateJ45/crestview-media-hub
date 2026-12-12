<script lang="ts">
	// The chat picture viewer (team chat step 5, DESIGN.md "Chat"): a native <dialog>, so focus is
	// trapped, Escape closes and the room behind cannot be tabbed into; focus returns to the
	// picture that opened it. Arrow keys and the two round buttons move between the room's
	// pictures; the caption is the writer's words, else "Picture from <first name>". Leaders who
	// may also upload to the media library get "Move to the media library" (a draft there, so the
	// library's release rules decide whether it is ever public). Zoom: wheel, pinch, double-click or
	// double-tap (fit or 2x), plus, minus and reset buttons (keys + - 0), drag to pan when zoomed;
	// Download and Open original are plain links to the same address; an ALT badge shows the
	// picture's words as plain text. Reduced motion: it appears with a fade only, zoom never glides.
	import { tick } from 'svelte';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import { clock, type ViewerPic } from '#lib/chat-ui.js';

	let {
		pics,
		onmove
	}: {
		pics: ViewerPic[];
		/** Leaders only: copy one into the media library. Resolves to words for the person. */
		onmove?: (id: string) => Promise<string>;
	} = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let at = $state(0);
	let note = $state('');
	let busy = $state(false);
	let opener: HTMLElement | null = null;
	let showAlt = $state(false);

	// Zoom and pan: scale 1 is "fit"; the offset is in pixels from the frame's centre.
	const MAX = 5;
	let scale = $state(1);
	let tx = $state(0);
	let ty = $state(0);
	let frame = $state<HTMLElement | null>(null);
	const pointers = new Map<number, { x: number; y: number }>();
	let pinch0 = 0;
	let pinchScale = 1;
	let dragFrom: { x: number; y: number; tx: number; ty: number } | null = null;
	let lastTap = 0;
	let moved = false;

	function clampPan() {
		if (!frame) return;
		const mx = (frame.clientWidth * (scale - 1)) / 2;
		const my = (frame.clientHeight * (scale - 1)) / 2;
		tx = Math.max(-mx, Math.min(mx, tx));
		ty = Math.max(-my, Math.min(my, ty));
	}
	/** Zoom to `next`, keeping the point under (cx, cy) (from the frame's centre) where it is. */
	function zoomTo(next: number, cx = 0, cy = 0) {
		const n = Math.max(1, Math.min(MAX, next));
		const k = n / scale;
		tx = cx - (cx - tx) * k;
		ty = cy - (cy - ty) * k;
		scale = n;
		if (n === 1) ((tx = 0), (ty = 0));
		clampPan();
	}
	function resetZoom() {
		scale = 1;
		tx = 0;
		ty = 0;
	}
	function centred(clientX: number, clientY: number) {
		const r = frame?.getBoundingClientRect();
		return r
			? { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) }
			: { x: 0, y: 0 };
	}
	function toggleZoom(clientX: number, clientY: number) {
		const c = centred(clientX, clientY);
		if (scale > 1) resetZoom();
		else zoomTo(2, c.x, c.y);
	}
	function onwheel(e: WheelEvent) {
		e.preventDefault();
		const c = centred(e.clientX, e.clientY);
		zoomTo(scale * Math.exp(-e.deltaY / 300), c.x, c.y);
	}
	// Svelte listens to wheel passively, and a passive listener cannot stop the page scrolling.
	function wheelOn(node: HTMLElement) {
		node.addEventListener('wheel', onwheel, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', onwheel) };
	}
	function down(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		moved = false;
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
			pinchScale = scale;
			dragFrom = null;
		} else if (pointers.size === 1) {
			dragFrom = { x: e.clientX, y: e.clientY, tx, ty };
		}
	}
	function pmove(e: PointerEvent) {
		if (!pointers.has(e.pointerId)) return;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			const c = centred((a.x + b.x) / 2, (a.y + b.y) / 2);
			zoomTo((pinchScale * Math.hypot(a.x - b.x, a.y - b.y)) / pinch0, c.x, c.y);
			moved = true;
		} else if (dragFrom && scale > 1) {
			const dx = e.clientX - dragFrom.x;
			const dy = e.clientY - dragFrom.y;
			if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
			tx = dragFrom.tx + dx;
			ty = dragFrom.ty + dy;
			clampPan();
		}
	}
	function up(e: PointerEvent) {
		const was = pointers.size;
		pointers.delete(e.pointerId);
		if (pointers.size === 1) {
			const [p] = [...pointers.values()];
			dragFrom = { x: p.x, y: p.y, tx, ty };
		} else dragFrom = null;
		// A touch double-tap (the browser sends no double-click for it with touch-action: none).
		if (e.pointerType === 'touch' && was === 1 && !moved) {
			const now = e.timeStamp;
			if (now - lastTap < 300) (toggleZoom(e.clientX, e.clientY), (lastTap = 0));
			else lastTap = now;
		}
	}

	const current = $derived(pics[Math.min(at, pics.length - 1)]);

	export async function open(id: string, from: HTMLElement | null) {
		const i = pics.findIndex((p) => p.id === id);
		if (i < 0) return;
		opener = from;
		at = i;
		note = '';
		showAlt = false;
		resetZoom();
		dialog?.showModal();
		await tick();
		dialog?.querySelector<HTMLElement>('[data-close]')?.focus();
	}
	function step(d: number) {
		if (pics.length < 2) return;
		at = (at + d + pics.length) % pics.length;
		note = '';
		showAlt = false;
		resetZoom();
	}
	function onkey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') (e.preventDefault(), step(1));
		else if (e.key === 'ArrowLeft') (e.preventDefault(), step(-1));
		else if (e.key === '+' || e.key === '=') (e.preventDefault(), zoomTo(scale * 1.5));
		else if (e.key === '-' || e.key === '_') (e.preventDefault(), zoomTo(scale / 1.5));
		else if (e.key === '0') (e.preventDefault(), resetZoom());
	}
	const close = () => dialog?.close();

	async function move() {
		if (!onmove || !current || busy) return;
		busy = true;
		note = await onmove(current.id);
		busy = false;
	}
</script>

<dialog
	bind:this={dialog}
	class="viewer"
	aria-label="Picture viewer"
	onkeydown={onkey}
	onclose={() => opener?.focus()}
	onclick={(e) => e.target === dialog && close()}
>
	{#if current}
		<div class="bar">
			<p class="who">
				<strong>{current.who}</strong>
				<span>{clock(current.at)}</span>
				{#if pics.length > 1}<span aria-live="polite">· {at + 1} of {pics.length}</span>{/if}
			</p>
			{#if onmove && !current?.file}
				{#if current.moved}
					<span class="done"><Icon name="check" size={16} /> In the library</span>
				{:else}
					<Button variant="secondary" size="sm" icon="image" {busy} onclick={move}>
						Move to the media library
					</Button>
				{/if}
			{/if}
			<button type="button" class="round" data-close onclick={close} aria-label="Close the viewer">
				<Icon name="close" size={20} />
			</button>
		</div>
		<div class="stage">
			<button
				type="button"
				class="round side"
				onclick={() => step(-1)}
				aria-label="Previous picture"
				disabled={pics.length < 2}
			>
				<Icon name="arrow-left" size={20} />
			</button>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="frame"
				class:zoomed={scale > 1}
				bind:this={frame}
				use:wheelOn
				onpointerdown={down}
				onpointermove={pmove}
				onpointerup={up}
				onpointercancel={up}
				ondblclick={(e) => toggleZoom(e.clientX, e.clientY)}
			>
				{#key current.id}
					<img
						class="pic"
						src={current.url}
						alt={current.alt}
						width={current.width}
						height={current.height}
						decoding="async"
						draggable="false"
						style:transform="translate({tx}px, {ty}px) scale({scale})"
					/>
				{/key}
			</div>
			<button
				type="button"
				class="round side"
				onclick={() => step(1)}
				aria-label="Next picture"
				disabled={pics.length < 2}
			>
				<Icon name="arrow-right" size={20} />
			</button>
		</div>
		<div class="tools">
			<div class="zoom" role="group" aria-label="Zoom">
				<button
					type="button"
					class="round"
					onclick={() => zoomTo(scale / 1.5)}
					aria-label="Zoom out (minus key)"
					disabled={scale <= 1}
				>
					<span aria-hidden="true">&minus;</span>
				</button>
				<button
					type="button"
					class="reset"
					onclick={resetZoom}
					aria-label="Reset zoom (0 key)"
					disabled={scale === 1}
				>
					{Math.round(scale * 100)}%
				</button>
				<button
					type="button"
					class="round"
					onclick={() => zoomTo(scale * 1.5)}
					aria-label="Zoom in (plus key)"
					disabled={scale >= MAX}
				>
					<Icon name="plus" size={20} />
				</button>
			</div>
			{#if current.alt}
				<button
					type="button"
					class="alt"
					aria-pressed={showAlt}
					onclick={() => (showAlt = !showAlt)}
				>
					ALT
				</button>
			{/if}
			<a class="tl" href={current.url} download>
				<Icon name="arrow-down" size={16} /> Download
			</a>
			<a class="tl" href={current.url} target="_blank" rel="noopener">
				<Icon name="external" size={16} /> Open original
			</a>
		</div>
		{#if showAlt && current.alt}<p class="altwords" role="note">{current.alt}</p>{/if}
		<p class="cap">{current.alt}</p>
		{#if note}<p class="note" role="status">{note}</p>{/if}
	{/if}
</dialog>

<style>
	.viewer {
		border: 0;
		padding: var(--s-3);
		width: min(96vw, 72rem);
		max-height: 96dvh;
		background: var(--black);
		color: var(--white);
		border-radius: var(--r-lg);
		box-shadow: var(--e-3);
	}
	.viewer[open] {
		animation: viewer-in var(--dur-2) var(--ease-out);
	}
	.viewer::backdrop {
		background: color-mix(in srgb, var(--black) 80%, transparent);
	}
	@keyframes viewer-in {
		from {
			opacity: 0;
			transform: scale(0.97);
		}
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
		min-height: var(--tap);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1);
		margin: 0 auto 0 0;
		font-size: var(--t-sm);
	}
	.who span {
		color: color-mix(in srgb, var(--white) 72%, transparent);
		font-variant-numeric: tabular-nums;
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		color: color-mix(in srgb, var(--white) 80%, transparent);
	}
	.stage {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.frame {
		display: grid;
		place-items: center;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--r-sm);
		touch-action: none;
		cursor: zoom-in;
	}
	.frame.zoomed {
		cursor: grab;
	}
	.pic {
		justify-self: center;
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 72dvh;
		object-fit: contain;
		border-radius: var(--r-sm);
		user-select: none;
		animation: pic-in var(--dur-swap) var(--ease-out);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.zoom {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.zoom .round {
		font-size: var(--t-lg);
	}
	.reset,
	.alt,
	.tl {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--white) 16%, transparent);
		color: var(--white);
		font: inherit;
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		text-decoration: none;
		cursor: pointer;
	}
	.alt {
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.alt[aria-pressed='true'] {
		background: var(--white);
		color: var(--black);
	}
	.reset:hover:not(:disabled),
	.alt:hover,
	.tl:hover {
		background: color-mix(in srgb, var(--white) 26%, transparent);
	}
	.alt[aria-pressed='true']:hover {
		background: var(--white);
	}
	.reset:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.reset:focus-visible,
	.alt:focus-visible,
	.tl:focus-visible {
		outline: 3px solid var(--white); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the pill */
	}
	.altwords {
		max-width: 60ch;
		margin: var(--s-2) auto 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--white) 12%, transparent);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	@keyframes pic-in {
		from {
			opacity: 0;
		}
	}
	.round {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--white) 16%, transparent);
		color: var(--white);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.round:hover:not(:disabled) {
		background: color-mix(in srgb, var(--white) 26%, transparent);
	}
	.round:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.round:focus-visible {
		outline: 3px solid var(--white); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the round button */
	}
	.cap {
		margin: var(--s-2) 0 0;
		text-align: center;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.note {
		margin: var(--s-1) 0 0;
		text-align: center;
		font-size: var(--t-sm);
		color: color-mix(in srgb, var(--white) 80%, transparent);
	}
	/* Phones: the side buttons sit under the picture so it can use the full width. */
	@media (max-width: 639.98px) {
		.stage {
			grid-template-columns: 1fr 1fr;
		}
		.frame {
			grid-column: 1 / -1;
			grid-row: 1;
		}
		.side:first-of-type {
			justify-self: start;
		}
		.side:last-of-type {
			justify-self: end;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.viewer[open] {
			animation: viewer-fade var(--dur-1) linear;
		}
		.pic {
			animation: none;
		}
		.round {
			transition: none;
		}
	}
	@keyframes viewer-fade {
		from {
			opacity: 0;
		}
	}
</style>
