<script lang="ts">
	// A gallery's pictures in even rows (each keeps its shape) with a lightbox (a native <dialog>:
	// focus is trapped, Escape closes, and the page behind cannot be tabbed into). Arrow keys, the
	// two round buttons and a swipe on touch move between pictures; each picture has its own Download link. Used by the signed-in
	// gallery page and by the shared-link page, so both look and work the same.
	// Captions are the library's own words (never a person's name); with none, the alt text.
	import { tick } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';

	type Pic = {
		id: string;
		alt: string;
		caption: string;
		thumb: string;
		srcset: string;
		full: string;
		width: number;
		height: number;
	};

	// `menu`: a right-click or long press on a picture offers Open and Download (signed-in pages
	// only: the shared-link page is public, where a visitor never gets a menu).
	let {
		pics,
		downloadBase,
		menu = false
	}: { pics: Pic[]; downloadBase: string; menu?: boolean } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let at = $state(0);
	let opener: HTMLElement | null = null;

	const current = $derived(pics[at]);

	async function open(i: number, from: HTMLElement) {
		opener = from;
		at = i;
		dialog?.showModal();
		await tick();
		dialog?.querySelector<HTMLElement>('[data-close]')?.focus();
	}
	function step(d: number) {
		if (!pics.length) return;
		at = (at + d + pics.length) % pics.length;
	}
	function onkey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') (e.preventDefault(), step(1));
		else if (e.key === 'ArrowLeft') (e.preventDefault(), step(-1));
	}
	const close = () => dialog?.close();

	// Swipe left or right on the picture to move (touch only; the buttons and arrow keys stay).
	let downX: number | null = null;
	function ondown(e: PointerEvent) {
		downX = e.pointerType === 'mouse' ? null : e.clientX;
	}
	function onup(e: PointerEvent) {
		if (downX === null) return;
		const dx = e.clientX - downX;
		downX = null;
		if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
	}
	/** Width over height: the tile's share of its row (a square when the size is not known). */
	const ratio = (p: Pic) => (p.width > 0 && p.height > 0 ? p.width / p.height : 1);
</script>

<ul class="grid" aria-label="Pictures">
	{#each pics as p, i (p.id)}
		<li
			style:--ar={ratio(p)}
			use:contextMenu={{
				media: true,
				items: (node) =>
					menu
						? {
								label: p.alt || `Picture ${i + 1}`,
								groups: [
									[
										{
											label: 'Open',
											icon: 'image',
											onselect: () => open(i, node.querySelector('button') ?? node)
										},
										{ label: 'Download', icon: 'download', href: `${downloadBase}?pic=${p.id}` }
									]
								]
							}
						: null
			}}
		>
			<button
				type="button"
				class="tile"
				aria-label={`Open picture ${i + 1} of ${pics.length}: ${p.alt}`}
				onclick={(e) => open(i, e.currentTarget)}
			>
				<img
					src={p.thumb}
					srcset={p.srcset}
					sizes="(min-width: 1024px) 20rem, 50vw"
					alt={p.alt}
					width={p.width}
					height={p.height}
					loading="lazy"
				/>
			</button>
		</li>
	{/each}
</ul>

<dialog
	bind:this={dialog}
	class="lightbox"
	aria-label="Picture viewer"
	onkeydown={onkey}
	onclose={() => opener?.focus()}
	onclick={(e) => e.target === dialog && close()}
>
	{#if current}
		<div class="bar">
			<span class="count" aria-live="polite">{at + 1} of {pics.length}</span>
			<Button
				variant="secondary"
				size="sm"
				icon="download"
				href={`${downloadBase}?pic=${current.id}`}
			>
				Download
			</Button>
			<button type="button" class="round" data-close onclick={close} aria-label="Close the viewer">
				<Icon name="close" size={20} />
			</button>
		</div>
		<!-- A swipe is an extra: the two buttons and the arrow keys do the same. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="stage"
			onpointerdown={ondown}
			onpointerup={onup}
			onpointercancel={() => (downX = null)}
		>
			<button
				type="button"
				class="round prev"
				onclick={() => step(-1)}
				aria-label="Previous picture"
				disabled={pics.length < 2}
			>
				<Icon name="arrow-left" size={20} />
			</button>
			<img src={current.full} alt={current.alt} draggable="false" />
			<button
				type="button"
				class="round next"
				onclick={() => step(1)}
				aria-label="Next picture"
				disabled={pics.length < 2}
			>
				<Icon name="arrow-right" size={20} />
			</button>
		</div>
		<p class="cap">{current.caption || current.alt}</p>
	{/if}
</dialog>

<style>
	/* Even rows: every picture keeps its shape and a row is one height, so nothing is cropped to
	   a square. A tile takes its width from its shape (--ar); the last row is not stretched. */
	.grid {
		--row: 5rem;
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	/* A phone fits two landscape pictures in a row (a short row stretches up to 1.8 times, so a few pictures fill the width); wider screens get taller rows. */
	@media (min-width: 480px) {
		.grid {
			--row: 8.5rem;
		}
	}
	@media (min-width: 640px) {
		.grid {
			--row: 12rem;
		}
	}
	@media (min-width: 1280px) {
		.grid {
			--row: 13rem;
		}
	}
	.grid::after {
		content: '';
		flex: 1000 1 0;
	}
	.grid li {
		flex: var(--ar) 1 calc(var(--row) * var(--ar));
		max-width: calc(var(--row) * var(--ar) * 1.8);
		min-width: 0;
	}
	.tile {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		cursor: zoom-in;
		overflow: hidden;
		aspect-ratio: var(--ar);
	}
	.tile:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	.tile img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.tile:hover img {
		transform: scale(1.03);
	}
	.lightbox {
		container-type: inline-size;
		border: 0;
		padding: var(--s-3);
		width: min(96vw, 72rem);
		max-height: 96dvh;
		background: var(--black);
		color: var(--white);
		border-radius: var(--r-lg);
	}
	.lightbox::backdrop {
		background: color-mix(in srgb, var(--black) 80%, transparent);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-3);
		min-height: 44px;
	}
	.count {
		margin-right: auto;
		font-size: var(--t-sm);
	}
	.stage {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.stage img {
		width: 100%;
		max-height: 72dvh;
		object-fit: contain;
		min-width: 0;
	}
	.round {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: 50%;
		background: color-mix(in srgb, var(--white) 16%, transparent);
		color: var(--white);
		cursor: pointer;
	}
	.round:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.round:focus-visible {
		outline: var(--ring-w-2) solid var(--white);
		outline-offset: var(--ring-w-2);
	}
	.cap {
		margin: var(--s-3) 0 0;
		font-size: var(--t-sm);
		text-align: center;
	}
	/* On a phone the picture takes the row and the two buttons sit under it: never hidden. */
	@container (max-width: 40rem) {
		.stage {
			grid-template-columns: 1fr 1fr;
			grid-template-areas: 'pic pic' 'prev next';
		}
		.stage img {
			grid-area: pic;
		}
		.prev {
			grid-area: prev;
			justify-self: start;
		}
		.next {
			grid-area: next;
			justify-self: end;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
		.tile:hover {
			transform: none;
		}
	}
</style>
