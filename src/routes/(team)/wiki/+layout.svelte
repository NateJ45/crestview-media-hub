<script lang="ts">
	// The guides frame (2026-11-22 polish). The guides home is an Academy view, full width under
	// the Academy header; the tree appears while reading a guide. From 1200px: a calm guide tree (sticky, its own
	// scroll, can be hidden and stays hidden on this device) beside the article. The current
	// guide's headings sit under its row in the tree, with scroll-spy, so "On this page" is
	// always in view without squeezing the article. From 1600px (or 1280px with the tree
	// hidden) they move to the guide's page aside on the right (ui/PageAside, in the page). Under 1200px: a slim sticky bar with
	// "All guides", "On this page" and "Search", each opening a sheet or the search.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Sheet } from '#lib/components/ui/index.js';
	import GuideTree from '#lib/components/wiki/GuideTree.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { contentsOf } from '#lib/page-aside.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import type { DocHeading } from '#lib/editor/types.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const TREE_KEY = 'cv-wiki-tree-hidden';
	// Stored: '1' = hidden, '0' = kept open on a mid-width screen, none = the width decides.

	const headings = $derived<DocHeading[]>(
		contentsOf((page.data as { doc?: { headings: DocHeading[] } }).doc?.headings ?? [])
	);
	const currentId = $derived((page.data as { page?: { id: string } }).page?.id ?? null);
	const reading = $derived(!!currentId);
	const rail = $derived(headings.length > 1);

	let tocOpen = $state(false);

	afterNavigate(() => {
		wikiUi.treeOpen = false;
		tocOpen = false;
	});

	function setTreeHidden(on: boolean) {
		wikiUi.treeHidden = on;
		// Showing it again is a choice to keep it, even on a mid-width screen.
		wikiUi.treeKeep = !on;
		try {
			localStorage.setItem(TREE_KEY, on ? '1' : '0');
		} catch {
			/* private mode: it just resets next time */
		}
	}

	// Which heading is current: the last one that has scrolled past the top of the page.
	function track() {
		const els = headings
			.map((h) => document.getElementById(h.id))
			.filter((e): e is HTMLElement => !!e);
		let active = '';
		for (const el of els) {
			if (el.getBoundingClientRect().top <= 120) active = el.id;
			else break;
		}
		wikiUi.activeHeading = active || els[0]?.id || '';
	}

	let frame = 0;
	function onScroll() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			track();
		});
	}
	onMount(() => {
		try {
			const v = localStorage.getItem(TREE_KEY);
			wikiUi.treeHidden = v === '1';
			wikiUi.treeKeep = v === '0';
		} catch {
			/* no storage */
		}
		addEventListener('scroll', onScroll, { passive: true });
		return () => {
			removeEventListener('scroll', onScroll);
			if (frame) cancelAnimationFrame(frame);
		};
	});
	$effect(() => {
		void headings;
		void page.url.pathname;
		// After the new page has rendered.
		queueMicrotask(track);
	});
</script>

{#if reading}
	<div class="pbar" role="navigation" aria-label="Guide tools">
		<button type="button" class="pb" onclick={() => (wikiUi.treeOpen = true)}>
			<Icon name="menu" size={20} />All guides
		</button>
		{#if rail}
			<button type="button" class="pb" onclick={() => (tocOpen = true)}>
				<Icon name="list" size={20} />On this page
			</button>
		{/if}
		<button type="button" class="pb" onclick={() => openSearch()}>
			<Icon name="search" size={20} />Search
		</button>
	</div>
{/if}

<div class="page-wrap">
	<div
		class="frame"
		class:rail
		class:notree={!reading || wikiUi.treeHidden}
		class:wiki-dflt={reading && !wikiUi.treeHidden && !wikiUi.treeKeep}
	>
		{#if reading && !wikiUi.treeHidden}
			<aside class="tree-col" aria-label="Guides">
				<div class="tree-box">
					<div class="tree-head">
						<a class="all" href="/wiki">All guides</a>
						<button type="button" class="hide" onclick={() => setTreeHidden(true)}>
							<span class="flip"><Icon name="chevron" size={18} /></span>Hide
							<span class="visually-hidden"> the guide list</span>
						</button>
					</div>
					<GuideTree tree={data.tree} {currentId} {headings} />
				</div>
			</aside>
		{/if}

		<div class="article" class:reading>
			{#if reading && !wikiUi.treeHidden && !wikiUi.treeKeep}
				<!-- From 1200 to 1439px the tree starts folded so the page aside fits beside the
				     article; this button brings it back (and keeps it). -->
				<div class="show-row wiki-dflt-row">
					<button type="button" class="show" onclick={() => setTreeHidden(false)}>
						<Icon name="menu" size={20} />Show the guide list
					</button>
				</div>
			{/if}
			{#if reading && wikiUi.treeHidden}
				<div class="show-row">
					<button type="button" class="show" onclick={() => setTreeHidden(false)}>
						<Icon name="menu" size={20} />Show the guide list
					</button>
				</div>
			{/if}
			{@render children()}
		</div>
	</div>
</div>

<Sheet bind:open={wikiUi.treeOpen} title="All guides">
	<GuideTree tree={data.tree} {currentId} />
</Sheet>

<Sheet bind:open={tocOpen} title="On this page">
	<OnThisPage {headings} onpick={() => (tocOpen = false)} />
</Sheet>

<style>
	/* Phones and tablets: one slim bar that stays at the top while you read. */
	.pbar {
		position: sticky;
		top: 0;
		z-index: 20;
		display: flex;
		gap: var(--s-2);
		padding: var(--s-2) var(--gutter);
		background: color-mix(in srgb, var(--bg) 92%, transparent);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--ln);
	}
	.pb {
		flex: 1 1 0;
		min-width: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ln2);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}
	.pb:focus-visible,
	.hide:focus-visible,
	.show:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.frame {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.tree-col {
		display: none;
	}
	/* "On this page" lives in the guide's page aside (ui/PageAside) and shows there only when the
	   tree is not already listing the headings under the current guide (see below). */
	.frame :global(.aside-toc) {
		display: none;
	}
	.article {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	/* A guide is a reading page: it takes the whole column so its page aside (ui/PageAside) can centre
	   the text (the page sets its measure) and pin the aside to the right edge, like a document app. */
	.article.reading {
		width: 100%;
	}
	.show-row {
		display: none;
	}
	@media (min-width: 1200px) {
		.pbar {
			display: none;
		}
		.frame {
			grid-template-columns: 272px minmax(0, 1fr);
			gap: var(--s-8);
		}
		.frame.notree {
			grid-template-columns: minmax(0, 1fr);
		}
		.tree-col {
			display: block;
			/* Full height of the row, so the sticky box inside has room to travel. */
			align-self: stretch;
			border-right: 1px solid var(--ln);
			margin-right: calc(-1 * var(--s-4));
		}
		.tree-box {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--s-4));
			max-height: calc(100dvh - var(--rail-top, 0px) - var(--s-8));
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
		}
		.tree-box {
			padding: 0 var(--s-3) var(--s-4) 0;
		}
		.tree-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--s-2);
			margin-bottom: var(--s-1);
		}
		.all {
			display: flex;
			align-items: center;
			min-height: var(--tap);
			padding: 0 var(--s-3);
			font-weight: 700;
			color: var(--ink);
			text-decoration: none;
			border-radius: var(--r-sm);
		}
		.all:hover {
			background: var(--sf2);
		}
		.hide,
		.show {
			display: inline-flex;
			align-items: center;
			gap: 4px;
			min-height: var(--tap);
			padding: 0 var(--s-3);
			border: 0;
			border-radius: var(--r-pill);
			background: transparent;
			color: var(--ink2);
			font: inherit;
			font-size: var(--t-sm);
			font-weight: 600;
			cursor: pointer;
		}
		.hide:hover,
		.show:hover {
			background: var(--sf2);
			color: var(--acc);
		}
		.show {
			box-shadow: inset 0 0 0 1px var(--ln2);
		}
		.show-row {
			display: flex;
		}
		.flip {
			display: inline-flex;
			transform: scaleX(-1);
		}
	}
	/* The headings leave the tree for the aside when there is room: wide screens, or narrower
	   ones with the tree hidden. */
	@media (min-width: 1280px) {
		.frame.notree.rail :global(.aside-toc) {
			display: block;
		}
	}
	@media (min-width: 1440px) {
		.frame {
			grid-template-columns: 300px minmax(0, 1fr);
		}
		.frame.notree {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (min-width: 1600px) {
		.frame.rail :global(.aside-toc) {
			display: block;
		}
		/* The aside shows the headings now, so the tree does not repeat them. */
		.frame.rail :global(.tree-toc) {
			display: none;
		}
	}
	@media print {
		.pbar,
		.tree-col,
		.show-row {
			display: none;
		}
		.frame,
		.frame.rail {
			display: block;
		}
		.frame :global(.aside-toc) {
			display: none;
		}
	}
</style>
