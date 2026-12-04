<script lang="ts">
	// A few pictures: a mosaic on a computer, a swipe row on a phone, and a bigger view (a native
	// dialog) when one is opened. DESIGN.md "Gallery block". Pictures come through resolvePhoto,
	// so one that is missing or not public ready draws the panel and is skipped by the bigger
	// view. Sizes come from the stored width and height, so nothing moves while they load.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import {
		galleryTiles,
		keyStep,
		nearestTile,
		openable,
		riseDelay,
		stepIndex,
		swipeStep
	} from '#lib/blocks/gallery.js';
	import type { GalleryBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: GalleryBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const tiles = $derived(galleryTiles(block.items, page.data.libraryPhotos));
	const list = $derived(openable(tiles));

	let row = $state<HTMLElement>();
	let dialog = $state<HTMLDialogElement>();
	let current = $state(0);
	let at = $state(0);
	let opener: HTMLElement | null = null;
	let touchStart: { x: number; y: number } | null = null;
	const shownPhoto = $derived(list[at]?.photo);

	// Phone row: which tile is first in view, for "3 / 7" and the Previous and Next buttons.
	function onScroll() {
		if (!row || !row.children.length) return;
		const kids = [...row.children] as HTMLElement[];
		current = nearestTile(
			kids.map((k) => k.offsetLeft - kids[0].offsetLeft),
			row.scrollLeft
		);
	}
	function scrollRow(by: -1 | 1) {
		if (!row) return;
		const kids = [...row.children] as HTMLElement[];
		onScroll(); // read the row now, not the last scroll event
		const to = Math.max(0, Math.min(kids.length - 1, current + by));
		const left = kids[to].offsetLeft - kids[0].offsetLeft;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' });
	}
	// The grid rises in once, as it enters. The hidden start state is CSS under html.js:not(.calm),
	// so without script or under reduced motion every tile is simply there.
	let entered = $state(false);
	onMount(() => {
		onScroll();
		if (!row || typeof IntersectionObserver === 'undefined') {
			entered = true;
			return;
		}
		const io = new IntersectionObserver(
			(es) => {
				if (es.some((e) => e.isIntersecting)) {
					entered = true;
					io.disconnect();
				}
			},
			{ rootMargin: '0px 0px -12% 0px' }
		);
		io.observe(row);
		return () => io.disconnect();
	});

	async function open(shown: number, el: HTMLElement) {
		if (shown < 0) return;
		opener = el;
		at = shown;
		await tick();
		dialog?.showModal();
	}
	function go(by: -1 | 1) {
		at = stepIndex(at, by, list.length);
	}
	function close() {
		dialog?.close();
	}
	function onKey(e: KeyboardEvent) {
		const next = keyStep(e.key, at, list.length);
		if (next === null) return;
		e.preventDefault();
		at = next;
	}
	function onClosed() {
		// A native dialog hands focus back to what opened it; make sure when it does not.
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

{#if tiles.length}
	<section class="gallery" id={block.id} aria-labelledby={headId} use:reveal>
		<SectionHeader display id={headId} title={block.title} lede={block.lede} />

		<!-- On a phone the row scrolls sideways and the pictures take no focus, so the row itself
		     is a tab stop: arrow keys scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<ul
			class="row"
			class:entered
			tabindex="0"
			bind:this={row}
			onscroll={onScroll}
			aria-label="{block.title}, pictures"
		>
			{#each tiles as t (t.index)}
				<li
					class="tile"
					data-size={t.index === 0 ? 'lead' : t.size}
					style:--i={t.index}
					style:--d="{riseDelay(t.index)}ms"
				>
					<figure>
						{#if t.photo}
							<button
								type="button"
								class="frame"
								aria-label="Open larger: {t.caption || t.photo.alt}"
								onclick={(e) => open(t.shown, e.currentTarget)}
							>
								<img
									src={photoSrc(t.photo, 1200)}
									srcset={photoSrcset(t.photo)}
									sizes="(min-width: 1024px) {t.index === 0 ? 50 : 25}vw, 78vw"
									alt={t.photo.alt}
									width={t.photo.width}
									height={t.photo.height}
									loading={t.index < 4 ? 'eager' : 'lazy'}
									decoding="async"
									style:object-position={t.photo.position}
								/>
							</button>
						{:else}
							<div class="frame">
								<PhotoPlaceholder tone="photo" icon="camera" />
							</div>
						{/if}
						{#if t.caption}<figcaption>{t.caption}</figcaption>{/if}
					</figure>
				</li>
			{/each}
		</ul>

		{#if tiles.length > 1}
			<div class="pager">
				<p class="count" aria-live="polite">{current + 1} / {tiles.length}</p>
				<div class="pager-btns">
					<button
						type="button"
						class="pbtn"
						aria-label="Previous picture"
						disabled={current === 0}
						onclick={() => scrollRow(-1)}
					>
						<Icon name="arrow-left" size={20} stroke={2.2} />
					</button>
					<button
						type="button"
						class="pbtn"
						aria-label="Next picture"
						disabled={current >= tiles.length - 1}
						onclick={() => scrollRow(1)}
					>
						<Icon name="arrow-right" size={20} stroke={2.2} />
					</button>
				</div>
			</div>
		{/if}
	</section>

	<dialog
		bind:this={dialog}
		class="lightbox"
		aria-label="{block.title}: picture {at + 1} of {list.length}"
		onkeydown={onKey}
		onclose={onClosed}
		onclick={(e) => {
			if (e.target === dialog) close();
		}}
	>
		{#if shownPhoto}
			<div
				class="stage"
				role="presentation"
				ontouchstart={(e) => (touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
				ontouchend={touchEnd}
			>
				<img
					class="big"
					src={photoSrc(shownPhoto, 2400)}
					srcset={photoSrcset(shownPhoto)}
					sizes="100vw"
					alt={shownPhoto.alt}
					width={shownPhoto.width}
					height={shownPhoto.height}
					decoding="async"
				/>
			</div>
			<p class="cap">
				<span class="cap-n">{at + 1} / {list.length}</span>
				{list[at]?.caption}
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
				<ul class="strip" aria-label="All pictures">
					{#each list as t, i (t.index)}
						<li>
							<button
								type="button"
								class="thumb"
								class:on={i === at}
								aria-label="Picture {i + 1}: {t.caption || t.photo?.alt}"
								aria-current={i === at ? 'true' : undefined}
								onclick={() => (at = i)}
							>
								<img src={photoSrc(t.photo!, 1200)} alt="" width="64" height="64" loading="lazy" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</dialog>
{/if}

<style>
	.gallery {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	.row {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		gap: var(--pub-grid-gap);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		/* The next tile peeks past the edge: the page gutter is bled through. */
		margin-inline: calc(var(--pub-gutter) * -1);
		padding-inline: var(--pub-gutter);
		scroll-padding-inline: var(--pub-gutter);
	}
	.row::-webkit-scrollbar {
		display: none;
	}
	.tile {
		flex: 0 0 min(78vw, 340px);
		scroll-snap-align: start;
		min-width: 0;
	}
	figure {
		margin: 0;
		display: grid;
		gap: var(--s-2);
	}
	.frame {
		display: block;
		position: relative;
		width: 100%;
		aspect-ratio: 4 / 5;
		padding: 0;
		border: 0;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--ph);
		color: inherit;
	}
	button.frame {
		cursor: zoom-in;
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.frame :global(.ph),
	.frame :global(.photo) {
		border-radius: 0;
	}
	figcaption {
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-body);
	}
	.pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.count {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.pager-btns {
		display: flex;
		gap: var(--s-2);
	}
	.pbtn {
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.pbtn:active:not(:disabled) {
		transform: scale(0.96);
	}
	.pbtn:disabled {
		opacity: 0.4;
		cursor: default;
	}

	@media (min-width: 1024px) {
		.row {
			display: grid;
			grid-template-columns: repeat(12, minmax(0, 1fr));
			grid-auto-rows: clamp(170px, 15vw, 250px);
			grid-auto-flow: dense;
			gap: var(--pub-grid-gap);
			overflow: visible;
			margin-inline: 0;
			padding-inline: 0;
		}
		.tile {
			grid-column: span 3;
			grid-row: span 1;
		}
		.tile[data-size='lead'] {
			grid-column: span 6;
			grid-row: span 2;
		}
		.tile[data-size='wide'] {
			grid-column: span 6;
		}
		.tile[data-size='tall'] {
			grid-row: span 2;
		}
		figure {
			position: relative;
			height: 100%;
		}
		.frame {
			aspect-ratio: auto;
			height: 100%;
			border-radius: var(--r-xl);
		}
		.frame img {
			transition: transform var(--dur-3) var(--ease-out);
		}
		.tile:hover .frame img,
		.tile:focus-within .frame img {
			transform: scale(1.03);
		}
		/* The caption is a small bar inside the tile's lower edge, on a scrim. */
		figcaption {
			position: absolute;
			inset: auto 0 0;
			padding: var(--s-8) var(--s-4) var(--s-3);
			border-radius: 0 0 var(--r-xl) var(--r-xl);
			background: linear-gradient(
				180deg,
				transparent,
				color-mix(in srgb, var(--pub-stage) 88%, transparent)
			);
			color: var(--pub-on-stage);
			font-size: var(--t-sm);
			letter-spacing: var(--track-head);
			opacity: 0;
			transform: translateY(6px);
			transition:
				opacity var(--dur-2) var(--ease-out),
				transform var(--dur-2) var(--ease-out);
			pointer-events: none;
		}
		.tile:hover figcaption,
		.tile:focus-within figcaption {
			opacity: 1;
			transform: none;
		}
		@media (hover: none) {
			figcaption {
				opacity: 1;
				transform: none;
			}
		}
		.pager {
			display: none;
		}
		/* Rise in as the grid enters; the start state exists only with script and motion allowed. */
		:global(html.js:not(.calm)) .row:not(.entered) .tile {
			opacity: 0;
			transform: translateY(28px);
		}
		:global(html.js:not(.calm)) .row .tile {
			transition:
				opacity var(--dur-3) var(--ease-out) var(--d, 0ms),
				transform var(--dur-3) var(--ease-out) var(--d, 0ms);
		}
	}

	/* ---------- Bigger view ---------- */
	.lightbox {
		--lb-ink: #0c1018; /* the lightbox backdrop: always near-black, in both themes */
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
		grid-template-rows: minmax(0, 1fr) auto auto;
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
		max-height: calc(100dvh - 150px);
		width: auto;
		height: auto;
		object-fit: contain;
		border-radius: var(--r-sm);
	}
	.cap {
		margin: 0;
		padding: var(--s-1) 72px var(--s-3); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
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
	.lb:focus-visible,
	.thumb:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 2px;
	}
	.close {
		top: var(--s-2h);
		right: var(--s-2h);
	}
	.prev,
	.next {
		bottom: var(--s-5);
	}
	.prev {
		left: var(--s-2h);
	}
	.next {
		right: var(--s-2h);
	}
	.strip {
		display: none;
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
			padding: var(--s-16) 96px var(--s-2); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		}
		.big {
			max-height: calc(100dvh - 240px);
		}
		.strip {
			list-style: none;
			margin: 0;
			padding: 0 var(--s-4) var(--s-4);
			display: flex;
			justify-content: center;
			gap: var(--s-2);
			overflow-x: auto;
		}
		.thumb {
			display: block;
			width: 64px;
			height: 64px;
			padding: 0;
			border: 2px solid transparent;
			border-radius: var(--r-sm);
			overflow: hidden;
			background: none;
			cursor: pointer;
			opacity: 0.6;
			transition: opacity var(--dur-swap);
		}
		.thumb.on,
		.thumb:hover {
			opacity: 1;
		}
		.thumb.on {
			border-color: var(--white);
		}
		.thumb img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			display: block;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.lightbox,
		.frame img,
		.pbtn,
		.lb,
		figcaption {
			transition: none;
		}
		.tile:hover .frame img,
		.tile:focus-within .frame img {
			transform: none;
		}
	}
</style>
