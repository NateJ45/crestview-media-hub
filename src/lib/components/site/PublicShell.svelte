<script lang="ts">
	// The frame of every public page (docs/DESIGN.md "Public shell"): the page full bleed, two
	// corners laid over its top (TopLine), the Dock floating at the bottom, the Menu it opens,
	// the "Try a Sunday" dialog any /try link opens, and the closing footer. No sidebar, no bar,
	// no rounded panel. The signed-in areas use AppShell instead.
	import { page } from '$app/state';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import ShortcutHelp from '#lib/components/ShortcutHelp.svelte';
	import type { Snippet } from 'svelte';
	import Closing from './Closing.svelte';
	import Dock from './Dock.svelte';
	import TopLine from './TopLine.svelte';
	import TryDialog from './TryDialog.svelte';
	import { dockFor } from '#lib/content/hub.js';
	import { backHref, rememberHub } from './hub-return.js';
	import {
		editHref,
		editSlugFor,
		isFilmPage,
		jobFromHref,
		pagePath,
		pickedWords,
		shouldOpenTry,
		sundayFromHref,
		type TryJob
	} from './helpers.js';
	import type { PageMeta } from '#lib/blocks/types.js';
	import ContextMenu from '#lib/components/ui/ContextMenu.svelte';
	import { copyText, ctx, menuPoint, nativeFacts } from '#lib/components/ui/context-menu.svelte.js';
	import { keepsNative } from '#lib/context-menu.js';
	import { followsRules, notePress, opensPrerendered } from './prerender-press.js';

	let { children }: { children: Snippet } = $props();

	// "Back to the hub" for anyone signed in: the hub page they came from, else their home.
	let from = $state<string | null>(null);
	afterNavigate((nav) => {
		const url = nav.from?.url;
		from = rememberHub(url ? url.pathname + url.search : null);
	});
	const back = $derived(backHref(from, page.data.hubHome));

	// A public page the browser prerendered on hover or press opens as that finished copy: a
	// pointer press on a link to one of the six pages leaves the router for a whole-page load
	// (prerender-press.ts, src/lib/speculation.ts). Signed out only, like the rules themselves.
	beforeNavigate((nav) => {
		if (nav.type !== 'link' || !nav.to) return;
		const go = opensPrerendered(nav.to.url, nav.from?.url, {
			signedIn: !!page.data.hubHome,
			follows: followsRules()
		});
		if (!go) return;
		nav.cancel();
		location.assign(nav.to.url.href);
	});

	let menuOpen = $state(false);
	let tryOpen = $state(false);
	let tryJob = $state<TryJob>('any');
	let trySunday = $state<string | null>(null);

	// The film heroes (home and the three team pages) are dark and run under the corners, so they
	// are white there. /try's navy panel starts below the corners like any other first block
	// (wave 2.9). The leaders' preview of those pages (`/preview/<slug>`, with the preview strip up)
	// draws the same hero, so its corners take the same on-photo colours.
	const onDark = $derived(isFilmPage(page.url.pathname));
	// A page with no sections of its own (sign in, /try, a /go page, privacy, errors) has no Dock:
	// the corner holds its Menu, and nothing floats over the one thing to do.
	const nodock = $derived(!dockFor(pagePath(page.url.pathname)).items.length);

	// Any plain click on a link to /try opens the dialog instead. One listener for the whole
	// public shell, so a block, the Menu and the footer all work without knowing about it.
	function onclick(e: MouseEvent) {
		const a = (e.target as Element | null)?.closest?.('a');
		if (!a || !shouldOpenTry(e, a, page.url.pathname)) return;
		// Capture phase, so the router (which also listens for link clicks) never sees it.
		e.preventDefault();
		e.stopPropagation();
		tryJob = jobFromHref(a.getAttribute('href'));
		trySunday = sundayFromHref(a.getAttribute('href'));
		menuOpen = false;
		tryOpen = true;
	}

	// An editor's right-click on an editable page (DESIGN.md "Context menus"): "Edit these words" for
	// the line under the pointer, and the link to its section (the Dock's link to it). Visitors, and
	// anyone who may not edit pages, keep the browser's menu, as do links, pictures, selected text and
	// Shift for everyone.
	const editSlug = $derived(page.data.canEditPages ? editSlugFor(page.url.pathname) : null);
	function oncontextmenu(e: MouseEvent) {
		if (!editSlug || e.defaultPrevented) return;
		const f = nativeFacts(e);
		if (!f.el || f.coarse || f.optedOut) return;
		if (keepsNative({ ...f, innerLink: !!f.el.closest('a[href]'), ownsMedia: false })) return;
		const ids = ((page.data.meta as PageMeta | undefined)?.blocks ?? []).map((b) => b.id);
		let part = f.el.closest<HTMLElement>('main [id]');
		while (part && !ids.includes(part.id))
			part = part.parentElement?.closest<HTMLElement>('main [id]') ?? null;
		const link = part ? `${location.origin}${location.pathname}#${part.id}` : null;
		const line = f.el.closest('h1, h2, h3, h4, p, li, dt, dd, button, figcaption, blockquote');
		const words = part ? pickedWords(line?.textContent ?? '') : '';
		const opened = ctx.open(
			{
				label: 'This page',
				groups: [
					[
						{
							label: words ? 'Edit these words' : part ? 'Edit this section' : 'Edit this page',
							icon: 'edit',
							href: editHref(editSlug, part?.id, words)
						}
					],
					[
						!!link && {
							label: 'Copy link to this section',
							icon: 'link',
							onselect: () => void copyText(link, 'Link copied.')
						}
					]
				]
			},
			{ ...menuPoint(e, f.el), origin: part ?? undefined }
		);
		if (opened) e.preventDefault();
	}
</script>

<svelte:window
	onclickcapture={onclick}
	onpointerdowncapture={(e) => notePress(e)}
	{oncontextmenu}
/>
{#if editSlug}
	<ContextMenu links={false} />
	<!-- Loaded for editors only: a visitor's page never carries it. -->
	{#await import('./EditHere.svelte') then { default: EditHere }}<EditHere
			slug={editSlug}
		/>{/await}
{/if}

<a href="#main" class="skip">Skip to the page</a>
<div class="shell" class:nodock data-frame="public">
	<TopLine {onDark} {back} menu={nodock} bind:menuOpen />
	<main id="main" tabindex="-1" class:home={onDark}>
		{@render children()}
	</main>
	<Closing {back} />
</div>
<Dock bind:menuOpen {back} />
<TryDialog bind:open={tryOpen} job={tryJob} sunday={trySunday} />
<ShortcutHelp />

<style>
	/* A whole-page load between public pages (a prerendered page opening, prerender-press.ts)
	   fades like the router's own change of page instead of snapping. Both pages carry this. */
	@media (prefers-reduced-motion: no-preference) {
		@view-transition {
			navigation: auto;
		}
	}
	/* A field or anchor scrolled into view stops above the Dock, never under it. */
	:global(html:has(.shell:not(.nodock))) {
		scroll-padding-bottom: var(--dock-clear);
	}
	/* No Dock on the page: nothing keeps room for one. */
	.nodock {
		--dock-clear: var(--s-6);
	}
	.skip {
		position: absolute;
		left: var(--pub-gutter);
		top: -100px; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		z-index: var(--z-skip);
		padding: var(--s-3) var(--s-5);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		font-weight: var(--w-bold);
		box-shadow: var(--e-3);
	}
	.skip:focus {
		top: var(--s-3);
	}
	.shell {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		background: var(--bg);
	}
	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		outline: none;
		/* Full-bleed bands inside the page frame never make the page scroll sideways; clipping both
		   ways also rounds the foot when the footer shrinks the page (Closing.svelte). Clip makes no
		   scroll container, so sticky sections still stick. */
		overflow: clip;
		/* The page paints over the footer, which waits under it. */
		position: relative;
		z-index: 1;
		background: var(--bg);
		transform-origin: 50% 100%;
	}
	/* Reading content keeps to --pub-max in the middle; heroes and bands run full width. One
	   rhythm (DESIGN.md "Spacing system"): a --pub-section above, below and between sections, text
	   starting --pub-gutter in. The first block clears the corners; on the home page the hero runs
	   under them instead. */
	main > :global(.page-wrap) {
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: var(--pub-section) var(--pub-gutter);
		gap: var(--pub-stack-2);
	}
	/* A page of blocks: sections one --pub-section apart. Hand-built pages (sign in) keep the
	   closer --pub-stack-2 between their heading and their content. */
	main > :global(.page-wrap[data-rhythm='sections']) {
		gap: var(--pub-section);
	}
	/* Self-spaced bands (staged statement, jobs story, hub preview) carry their own padding. */
	main > :global(.page-wrap[data-rhythm='flush']) {
		gap: 0;
		padding-block: 0;
	}
	main > :global(.page-wrap:first-child) {
		padding-top: calc(var(--topline-h) + var(--pub-section-tight));
	}
	/* The sign-up form as the whole page (/try): its panel starts right under the corners, as the
	   sign-in panel does. */
	main > :global(.pub-closing-band:first-child) {
		padding-top: var(--topline-h);
	}
	/* Phones: while the Watch lamp sits under the brand, a light page starts below it. */
	@media (max-width: 479.98px) {
		.shell:has(:global(header.top:not(.dark) a.watch)) > main > :global(.page-wrap:first-child) {
			padding-top: calc(var(--topline-h) + var(--tap) + var(--pub-section-tight));
		}
		.shell:has(:global(header.top:not(.dark) a.watch))
			> main
			> :global(.pub-closing-band:first-child) {
			padding-top: calc(var(--topline-h) + var(--tap) + var(--s-3));
		}
	}
	/* The footer sits at the foot of a short page. */
	.shell > :global(.foot) {
		margin-top: auto;
	}
</style>
