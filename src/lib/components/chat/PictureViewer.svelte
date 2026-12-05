<script lang="ts">
	// The chat picture viewer (team chat step 5, DESIGN.md "Chat"): a native <dialog>, so focus is
	// trapped, Escape closes and the room behind cannot be tabbed into; focus returns to the
	// picture that opened it. Arrow keys and the two round buttons move between the room's
	// pictures; the caption is the writer's words, else "Picture from <first name>". Leaders who
	// may also upload to the media library get "Move to the media library" (a draft there, so the
	// library's release rules decide whether it is ever public). No download button: pictures in
	// chat stay in the hub. Reduced motion: it appears with a fade only.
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

	const current = $derived(pics[Math.min(at, pics.length - 1)]);

	export async function open(id: string, from: HTMLElement | null) {
		const i = pics.findIndex((p) => p.id === id);
		if (i < 0) return;
		opener = from;
		at = i;
		note = '';
		dialog?.showModal();
		await tick();
		dialog?.querySelector<HTMLElement>('[data-close]')?.focus();
	}
	function step(d: number) {
		if (pics.length < 2) return;
		at = (at + d + pics.length) % pics.length;
		note = '';
	}
	function onkey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') (e.preventDefault(), step(1));
		else if (e.key === 'ArrowLeft') (e.preventDefault(), step(-1));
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
			{#key current.id}
				<img
					class="pic"
					src={current.url}
					alt={current.alt}
					width={current.width}
					height={current.height}
					decoding="async"
				/>
			{/key}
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
	.pic {
		justify-self: center;
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 72dvh;
		object-fit: contain;
		border-radius: var(--r-sm);
		animation: pic-in var(--dur-swap) var(--ease-out);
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
		.pic {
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
