<script lang="ts">
	// A guides list as one browse row (round 2, adapted from Details Vault "Accordion Strips"):
	// a picture beside the row's heading and words, the list itself behind one button. Rows on
	// the same page stack into one ruled list. The picture opens from a thin strip to its full
	// height as the row scrolls into the middle of the screen (a CSS scroll timeline: no script,
	// no layout shift, since only its clip changes), brightening from 60% as it opens (a filter,
	// so the frame needs no dark fill of its own); from
	// 1024px it sticks beside the open list. Browsers without scroll timelines, and reduced
	// motion, show it open. A link to an anchor inside (/learn#creative, #learn-sound) opens the
	// list first, as FoldRow does. Learn only links out: the lists are the same components.
	import { onMount, type Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { photos } from '#lib/content/photos.js';

	let { block, children }: { block: GuidesBlock; children: Snippet } = $props();

	// The usual picture for each list: the desk for the jobs, a dim-room frame for photo and
	// video (one of the hub's own six, so it shows wherever the library is; a block's `photo` can
	// point at a Creative picture instead), the room itself for how it fits together.
	const USUAL: Partial<Record<GuidesBlock['variant'], string | null>> = {
		byJob: mediaRef(photos.sound),
		creative: mediaRef(photos.christmasEve),
		general: mediaRef(photos.stream)
	};
	const OPEN_WORDS: Partial<Record<GuidesBlock['variant'], string>> = {
		byJob: 'See the guides by job',
		creative: 'See the free lessons',
		general: 'See the guides'
	};

	const photo = $derived(
		resolvePhoto(block.photo || USUAL[block.variant], page.data.libraryPhotos)
	);
	const headId = $derived(`${block.id}-row`);
	let el = $state<HTMLDetailsElement>();

	function openFor(hash: string) {
		if (!el || hash.length < 2) return;
		let target: Element | null = null;
		try {
			target = document.getElementById(decodeURIComponent(hash.slice(1)));
		} catch {
			return;
		}
		if (!target || !el.contains(target)) return;
		if (!el.open) el.open = true;
		target.scrollIntoView();
	}
	onMount(() => openFor(location.hash));
	afterNavigate(() => openFor(location.hash));
</script>

<svelte:window onhashchange={() => openFor(location.hash)} />

<section class="browse pub-browse" aria-labelledby={headId}>
	<div class="pic" aria-hidden={photo ? undefined : 'true'}>
		<div class="frame">
			{#if photo}
				<PhotoPlaceholder {photo} sizes="(min-width: 1024px) 40vw, 92vw" />
			{:else}
				<PhotoPlaceholder tone={block.variant === 'creative' ? 'photo' : 'sound'} />
			{/if}
		</div>
	</div>
	<div class="words">
		<h2 id={headId} class="row-h">{block.title}</h2>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
		<details class="list" bind:this={el}>
			<summary>
				<span class="open-words">{OPEN_WORDS[block.variant] ?? 'See the list'}</span>
				<span class="mark" aria-hidden="true"></span>
			</summary>
			<div class="body">{@render children()}</div>
		</details>
	</div>
</section>

<style>
	.browse {
		position: relative;
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-stack-2);
		border-top: 1px solid var(--pub-rule);
	}
	/* The last row ends on its content, so the next section is one --pub-section below. */
	.browse:not(:has(+ :global(.pub-browse))) {
		padding-bottom: 0;
	}
	/* Rows on one page read as one list: cancel the page's gap between blocks. */
	:global(.pub-browse + .pub-browse) {
		margin-top: calc(-1 * var(--pub-section));
	}

	.pic {
		align-self: start;
	}
	.frame {
		position: relative;
		overflow: hidden;
		aspect-ratio: 16 / 8;
		border-radius: var(--r-xl);
	}
	/* In the flow (the frame's aspect ratio sizes it), so the picture counts as the row's content. */
	.frame > :global(*) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 0;
	}

	.words {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: start;
	}
	.row-h {
		margin: 0;
		font-family: var(--sans);
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		color: var(--pub-ink);
	}
	.lede {
		max-width: 36rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
		text-wrap: pretty;
	}
	.list {
		margin-top: var(--s-2);
	}
	summary {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: 0 var(--s-5);
		border: 1px solid var(--pub-ink);
		border-radius: var(--r-pill);
		cursor: pointer;
		list-style: none;
		font-weight: var(--w-semi);
		color: var(--pub-ink);
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	@media (hover: hover) {
		summary:hover {
			background: var(--pub-ink);
			color: var(--pub-paper);
		}
		summary:hover .mark::before,
		summary:hover .mark::after {
			background: var(--pub-paper);
		}
	}
	summary:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 3px;
	}
	.mark {
		position: relative;
		flex: none;
		width: 14px;
		height: 14px;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.mark::before,
	.mark::after {
		content: '';
		position: absolute;
		inset: var(--s-1h) 0 auto;
		height: 2px;
		border-radius: var(--r-hair);
		background: var(--pub-ink);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.mark::after {
		transform: rotate(90deg);
	}
	.list[open] .mark {
		transform: rotate(45deg);
	}
	.body {
		padding-top: var(--pub-stack-2);
	}
	/* The row already says the heading and its words: keep the list, drop the inner header. */
	.body :global(.sh) {
		display: none;
	}
	@supports (interpolate-size: allow-keywords) {
		.list {
			interpolate-size: allow-keywords;
		}
		.list::details-content {
			block-size: 0;
			overflow: clip;
			transition:
				block-size var(--dur-3) var(--ease-out),
				content-visibility var(--dur-3) allow-discrete;
		}
		.list[open]::details-content {
			block-size: auto;
		}
	}

	@media (min-width: 1024px) {
		.browse {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--pub-stack-3);
		}
		.pic {
			position: sticky;
			top: calc(var(--topline-h) + var(--pub-stack-2));
		}
		.frame {
			aspect-ratio: 4 / 3;
		}
	}

	/* The strip opening: only where the browser has view timelines and motion is welcome. */
	@supports (animation-timeline: view()) {
		@media (prefers-reduced-motion: no-preference) {
			.frame {
				animation: strip-open linear both;
				animation-timeline: view();
				animation-range: entry 0% cover 45%;
			}
			.frame :global(img) {
				animation: strip-bright linear both;
				animation-timeline: view();
				animation-range: entry 0% cover 45%;
			}
		}
	}
	@keyframes strip-open {
		from {
			clip-path: inset(38% 0 38% 0 round var(--r-xl));
		}
		to {
			clip-path: inset(0 0 0 0 round var(--r-xl));
		}
	}
	@keyframes strip-bright {
		from {
			filter: brightness(0.6);
		}
		to {
			filter: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		summary,
		.mark,
		.mark::before,
		.mark::after,
		.list::details-content {
			transition: none;
		}
	}
</style>
