<script lang="ts">
	// The guides frame. From 1280px: the guide tree (sticky), the article, and "On this page"
	// (sticky). 1024 to 1279px: the tree and the article. Phones: the article alone, with the
	// tree in a sheet from the "All guides" button under each title.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { Sheet } from '#lib/components/ui/index.js';
	import GuideTree from '#lib/components/wiki/GuideTree.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import type { WikiHeading } from '#lib/wiki/types.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const headings = $derived<WikiHeading[]>(
		(page.data as { doc?: { headings: WikiHeading[] } }).doc?.headings.filter(
			(h) => h.level <= 3
		) ?? []
	);
	const currentId = $derived((page.data as { page?: { id: string } }).page?.id ?? null);

	afterNavigate(() => {
		wikiUi.treeOpen = false;
	});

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

<div class="page-wrap">
	<div class="frame" class:rail={headings.length > 1}>
		<aside class="tree-col" aria-label="Guides">
			<div class="tree-box">
				<a class="all" href="/wiki">All guides</a>
				<GuideTree tree={data.tree} {currentId} />
			</div>
		</aside>

		<div class="article">{@render children()}</div>

		{#if headings.length > 1}
			<aside class="rail-col" aria-label="On this page">
				<div class="rail-box">
					<p class="rail-h">On this page</p>
					<OnThisPage {headings} />
				</div>
			</aside>
		{/if}
	</div>
</div>

<Sheet bind:open={wikiUi.treeOpen} title="All guides">
	<GuideTree tree={data.tree} {currentId} />
</Sheet>

<style>
	.frame {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.tree-col,
	.rail-col {
		display: none;
	}
	.article {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	@media (min-width: 1024px) {
		.frame {
			grid-template-columns: 272px minmax(0, 1fr);
			gap: var(--s-8);
		}
		.tree-col {
			display: block;
			/* Full height of the row, so the sticky box inside has room to travel. */
			align-self: stretch;
		}
		.tree-box,
		.rail-box {
			position: sticky;
			top: var(--s-4);
			max-height: calc(100dvh - var(--s-8));
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
		}
		.tree-box {
			padding: var(--s-2);
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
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
	}
	@media (min-width: 1280px) {
		.frame.rail {
			grid-template-columns: 272px minmax(0, 1fr) 220px;
		}
		.rail-col {
			display: block;
			align-self: stretch;
		}
		.rail-h {
			padding: 0 var(--s-4) var(--s-2);
			font-weight: 700;
			color: var(--ink);
		}
	}
	@media print {
		.tree-col,
		.rail-col {
			display: none;
		}
		.frame,
		.frame.rail {
			display: block;
		}
	}
</style>
