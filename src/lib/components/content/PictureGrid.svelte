<script lang="ts">
	// The picture variant of a content list: a grid of tiles, each one link to the picture's
	// page, with the description, a worded release chip and a line of facts. Same header and
	// toolbar as the other lists (ContentList `grid`). A video tile shows its poster and plays
	// a silent preview on hover or focus, with a play button for touch (VideoPreview); its link
	// is stretched over the tile so the button can sit beside it, not inside it.
	//
	// `selectable` (docs/DESIGN.md "Bulk selection", same shape as DataTable): each tile gets a
	// tick box beside its link. From 720px the box shows on tile hover and on focus (and stays
	// while ticked); on a phone it shows only in select mode (`selecting`, started by the page's
	// "Select" button), where a tap on a tile ticks it instead of opening it. Space ticks a focused
	// tile (Shift for a range); nothing needs a drag. The page owns the bar (`BulkBar`).
	import type { Snippet } from 'svelte';
	import VideoPreview from './VideoPreview.svelte';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';
	import type { CtxSpec } from '#lib/context-menu.js';

	type Item = {
		id: string;
		href: string;
		image: { src: string; alt: string; width: number; height: number; objectPosition?: string };
		/** A video: its file and poster (the image's src is the poster too). */
		video?: { src: string; poster: string | null };
	};

	let hot = $state<string | null>(null);

	let {
		items,
		chip,
		facts,
		selectable = false,
		selected = $bindable([]),
		selecting = $bindable(false),
		tilemenu
	}: {
		/** More for a tile's right-click menu: actions the page already offers another way. */
		tilemenu?: (item: Item) => CtxSpec['groups'];
		items: Item[];
		/** The release chip, drawn under the description. */
		chip?: Snippet<[Item]>;
		/** Plain lines at the foot of the tile. */
		facts?: Snippet<[Item]>;
		/** Tick boxes on the tiles (`bind:selected`, tile ids). */
		selectable?: boolean;
		selected?: string[];
		/** A phone's select mode: boxes show and a tap ticks (the page's "Select" button sets it). */
		selecting?: boolean;
	} = $props();

	let phone = $state(false);
	let anchor: string | null = null;
	let hadSel = false;
	const sel = $derived(new Set(selected));
	$effect(() => {
		const mq = matchMedia('(max-width: 719.98px)');
		const sync = () => (phone = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	// Select mode ends when the selection empties after having had something (BulkBar's "Done").
	$effect(() => {
		const n = selected.length;
		if (hadSel && n === 0) selecting = false;
		hadSel = n > 0;
	});

	/** A tile's context menu (DESIGN.md "Context menus"): its own link, and its tick box. The
	 *  picture is the tile's own, so the menu is ours there too (Shift keeps the browser's). */
	const tileMenu = (m: Item) =>
		linkMenu(
			m.image.alt || 'This picture',
			m.href,
			[
				selectable && {
					label: 'Select',
					icon: 'check' as const,
					checked: sel.has(m.id),
					onselect: () => tick(m.id, false)
				}
			],
			...(tilemenu?.(m) ?? [])
		);
	const menuOf = (m: Item) => ({
		items: () => tileMenu(m),
		links: true,
		media: true,
		touch: false
	});

	function tick(id: string, shift: boolean) {
		const on = !sel.has(id);
		let ids = [id];
		const keys = items.map((i) => i.id);
		if (shift && anchor !== null && keys.includes(anchor)) {
			const a = keys.indexOf(anchor);
			const b = keys.indexOf(id);
			ids = keys.slice(Math.min(a, b), Math.max(a, b) + 1);
		}
		const next = new Set(selected);
		for (const k of ids) {
			if (on) next.add(k);
			else next.delete(k);
		}
		selected = [...next];
		anchor = id;
	}
	/** On a phone in select mode a tap on a tile ticks it instead of opening it. */
	function press(e: MouseEvent, id: string) {
		if (selectable && phone && selecting) {
			e.preventDefault();
			tick(id, false);
		}
	}
	function key(e: KeyboardEvent, id: string) {
		if (!selectable || e.key !== ' ') return;
		const t = e.target as HTMLElement;
		if (!(t.classList.contains('tile') || t.classList.contains('stretch'))) return;
		e.preventDefault();
		tick(id, e.shiftKey);
	}
</script>

{#snippet box(m: Item)}
	{#if selectable}
		<label class="pick">
			<input
				type="checkbox"
				class="selbox"
				aria-label="Select {m.image.alt}"
				checked={sel.has(m.id)}
				onchange={(e) => {
					e.stopPropagation();
					tick(m.id, false);
				}}
			/>
		</label>
	{/if}
{/snippet}

<ul class="grid" class:selecting data-tour="picture-grid">
	{#each items as m (m.id)}
		{#if m.video}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions (keys and hover bubble from the tile link inside) -->
			<li
				class:picked={sel.has(m.id)}
				onkeydown={(e) => key(e, m.id)}
				onpointerenter={() => (hot = m.id)}
				onpointerleave={() => hot === m.id && (hot = null)}
				onfocusin={() => (hot = m.id)}
				onfocusout={() => hot === m.id && (hot = null)}
				use:contextMenu={menuOf(m)}
			>
				<div class="tile vt">
					<VideoPreview
						src={m.video.src}
						poster={m.video.poster}
						label={m.image.alt}
						active={hot === m.id}
					/>
					<a class="words stretch" href={m.href} onclick={(e) => press(e, m.id)}>
						<span class="alt">{m.image.alt}</span>
						{#if chip}<span class="chip">{@render chip(m)}</span>{/if}
						{#if facts}<span class="facts">{@render facts(m)}</span>{/if}
					</a>
				</div>
				{@render box(m)}
			</li>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions (keys and hover bubble from the tile link inside) -->
			<li class:picked={sel.has(m.id)} onkeydown={(e) => key(e, m.id)} use:contextMenu={menuOf(m)}>
				<a class="tile" href={m.href} onclick={(e) => press(e, m.id)}>
					<img
						src={m.image.src}
						alt=""
						width={m.image.width}
						height={m.image.height}
						loading="lazy"
						style:object-position={m.image.objectPosition}
					/>
					<span class="words">
						<span class="alt">{m.image.alt}</span>
						{#if chip}<span class="chip">{@render chip(m)}</span>{/if}
						{#if facts}<span class="facts">{@render facts(m)}</span>{/if}
					</span>
				</a>
				{@render box(m)}
			</li>
		{/if}
	{/each}
</ul>

<style>
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
	}
	li {
		position: relative;
	}
	.tile {
		display: grid;
		grid-template-rows: auto 1fr;
		height: 100%;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		background: var(--sf);
		transition:
			transform var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out);
	}
	@media (hover: hover) {
		.tile:hover {
			transform: translateY(-2px);
			box-shadow: var(--e-2);
		}
	}
	.tile:active {
		transform: scale(0.99);
	}
	.tile:focus-visible,
	.vt:has(.stretch:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.vt {
		position: relative;
	}
	/* Ticked: tinted and ringed, so the state is not colour alone (the box is ticked too). */
	li.picked .tile {
		border-color: var(--acc);
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.pick {
		position: absolute;
		top: var(--s-2);
		left: var(--s-2);
		z-index: 2;
		display: none;
		place-items: center;
		min-width: var(--btn-h);
		min-height: var(--btn-h);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--e-1);
		cursor: pointer;
	}
	.selbox {
		inline-size: var(--s-5);
		block-size: var(--s-5);
		margin: 0;
		accent-color: var(--acc);
		cursor: pointer;
	}
	.selbox:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* Phone: boxes only in select mode. */
	.selecting .pick {
		display: grid;
	}
	/* From 720px: on hover and on focus anywhere in the tile, and while ticked. */
	@media (min-width: 720px) {
		.pick {
			display: grid;
			opacity: 0;
			transition: opacity var(--dur-1) var(--ease-out);
		}
		li:hover .pick,
		li:focus-within .pick,
		li.picked .pick,
		.selecting .pick {
			opacity: 1;
		}
	}
	@media (pointer: coarse) {
		.pick {
			min-width: var(--tap);
			min-height: var(--tap);
		}
	}
	.stretch {
		color: inherit;
		text-decoration: none;
		outline: none;
	}
	.stretch::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.vt :global(.btn) {
		z-index: 1;
	}
	img {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		background: var(--sf2);
	}
	.words {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.alt {
		font-weight: var(--w-bold);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.facts {
		display: grid;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.tile,
		.tile:hover,
		.tile:active,
		.pick {
			transition: none;
			transform: none;
		}
	}
</style>
