<script lang="ts">
	// The picture variant of a content list: a dense grid of tiles, each one link to the picture's
	// page. A tile is the picture, its description (two lines at most), a worded state and one
	// quiet line of facts; no card around it, so the pictures carry the page. Two across on a
	// phone. A video tile shows its poster with its length in the corner and plays a silent preview
	// on hover or focus, with a play button for touch (VideoPreview); its link is stretched over
	// the tile so the button can sit beside it, not inside it.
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
		image: {
			src: string;
			/** The sizes to pick from (small WebP copies first), when the picture has them. */
			srcset?: string;
			alt: string;
			width: number;
			height: number;
			objectPosition?: string;
		};
		/** A video: its file and poster (the image's src is the poster too). */
		video?: { src: string; poster: string | null };
		/** A short fact over the picture's corner (a video's length, "0:08"). */
		tag?: string;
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
			{#if m.video}
				<div class="tile vt">
					<span class="pic">
						<VideoPreview
							src={m.video.src}
							poster={m.video.poster}
							label={m.image.alt}
							active={hot === m.id}
						/>
					</span>
					<a class="words stretch" href={m.href} onclick={(e) => press(e, m.id)}>
						<span class="alt">{m.image.alt || 'No description yet'}</span>
						{#if chip}<span class="chip">{@render chip(m)}</span>{/if}
						{#if facts}<span class="facts">{@render facts(m)}</span>{/if}
					</a>
				</div>
			{:else}
				<a class="tile" href={m.href} onclick={(e) => press(e, m.id)}>
					<span class="pic">
						<img
							src={m.image.src}
							srcset={m.image.srcset || undefined}
							sizes="(min-width: 640px) 16rem, 50vw"
							alt=""
							width={m.image.width}
							height={m.image.height}
							loading="lazy"
							style:object-position={m.image.objectPosition}
						/>
					</span>
					<span class="words">
						<span class="alt">{m.image.alt || 'No description yet'}</span>
						{#if chip}<span class="chip">{@render chip(m)}</span>{/if}
						{#if facts}<span class="facts">{@render facts(m)}</span>{/if}
					</span>
				</a>
			{/if}
			{#if m.tag}<span class="tag">{m.tag}</span>{/if}
			{@render box(m)}
		</li>
	{/each}
</ul>

<style>
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-5) var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 208px), 1fr));
	}
	/* Phones: two across, so a screen shows six pictures, not one and a half. */
	@media (max-width: 719.98px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-4) var(--s-3);
		}
	}
	li {
		position: relative;
		min-width: 0;
	}
	.tile {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		height: 100%;
		border-radius: var(--r-sm);
		color: inherit;
		text-decoration: none;
	}
	.pic {
		display: block;
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--sf2);
		border: var(--ring-w-1) solid var(--ln);
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	@media (hover: hover) {
		li:hover .pic {
			box-shadow: var(--e-2);
		}
	}
	.tile:focus-visible,
	.vt:has(.stretch:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.vt {
		position: relative;
	}
	/* Ticked: the picture is ringed in the accent and its box is ticked (never colour alone). */
	li.picked .pic {
		border-color: var(--acc);
		outline: var(--ring-w-2) solid var(--acc);
	}
	.tag {
		position: absolute;
		top: var(--s-2);
		right: var(--s-2);
		z-index: 1;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--ink);
		color: var(--sf);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		pointer-events: none;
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
		border-radius: var(--r-sm);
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
	/* From 720px: on hover and on focus anywhere in the tile, and while anything is ticked. */
	@media (min-width: 720px) {
		.pick {
			display: grid;
			opacity: 0;
			transition: opacity var(--dur-1) var(--ease-out);
		}
		li:hover .pick,
		li:focus-within .pick,
		li.picked .pick,
		.grid:has(.picked) .pick,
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
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
	}
	.words {
		display: grid;
		align-content: start;
		gap: var(--s-1);
		padding: 0 var(--s-h);
		min-width: 0;
	}
	.alt {
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.chip {
		min-width: 0;
	}
	.facts {
		color: var(--ink2);
		font-size: var(--t-xs);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: reduce) {
		.pic,
		.pick {
			transition: none;
		}
	}
</style>
