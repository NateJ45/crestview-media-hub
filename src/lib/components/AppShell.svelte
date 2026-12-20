<script lang="ts">
	// The frame of the signed-in areas (/my, /admin and /worship-team). See docs/DESIGN.md "Frame".
	// From 1024px one navy frame holds the page as a panel: the places along the top (TopRail), the
	// tools down the right (FrameRail, each opening a side panel) and the studio credit under it.
	// Below that a quiet row at the top and the places in a bottom bar (HubNav). The public pages
	// use site/PublicShell instead.
	import TopRail from './TopRail.svelte';
	import MusicBar from './music/MusicBar.svelte';
	import HubNav from './HubNav.svelte';
	import FrameRail from './frame/FrameRail.svelte';
	import FramePanels from './frame/FramePanels.svelte';
	import StudioCredit from './StudioCredit.svelte';
	import Landed from './search/Landed.svelte';
	import SharedNotice from './SharedNotice.svelte';
	import ActingBar from './ActingBar.svelte';
	import InstallWatch from './pwa/InstallWatch.svelte';
	import ShortcutHelp from './ShortcutHelp.svelte';
	import FeedbackSheet from './feedback/FeedbackSheet.svelte';
	import TourHost from './tours/TourHost.svelte';
	import ContextMenu from './ui/ContextMenu.svelte';
	import PullRefresh from './ui/PullRefresh.svelte';
	import PageShell from './ui/PageShell.svelte';
	import { settlePending, watchSubmits } from '#lib/forms/pending.svelte.js';
	import { onMount, untrack } from 'svelte';
	import { can } from '#lib/capabilities.js';
	import { page } from '$app/state';
	import { isPreviewing } from '#lib/home/preview.js';
	import type { Component, Snippet } from 'svelte';

	let {
		children,
		who = null
	}: {
		children: Snippet;
		/** The signed-in person. `shared`: signed in on a shared computer. */
		who?: { rota: string; role: string; shared?: boolean } | null;
	} = $props();
	// A coordinator's previewed home sends nothing: no tour, no feedback sheet.
	const previewing = $derived(isPreviewing(page.url, page.data.myRoles ?? []));
	// The maker's credit never sits on a live screen (DESIGN.md "Studio credit").
	const onLive = $derived(/^\/my\/schedule\/[^/]+\/live\/?$/.test(page.url.pathname));
	// Every post shows it is under way within 100ms, even a form with a plain `use:enhance`
	// (DESIGN.md "Feedback"); it settles when the page's answer lands.
	onMount(() => watchSubmits(document));
	// The search window and everything it draws (about 20 KB) come straight after the page is up, not
	// before it: pressing Search in that moment is kept (`searchState.open`) and opens as it lands.
	let Search = $state<Component>();
	onMount(() => void import('./wiki/WikiSearch.svelte').then((m) => (Search = m.default)));
	$effect(() => {
		// The answer: new data, a form result, an error or another address.
		void [page.data, page.form, page.status, page.url.href];
		// untrack: settling reads the pending set, which must not re-run this on every submit.
		untrack(settlePending);
	});
</script>

<a href="#main" class="skip">Skip to the page</a>
<div class="app" data-app-shell>
	{#if who}<TopRail {who} />{/if}
	<div class="mid">
		{#if who}<div class="rail-slot"><FrameRail /></div>{/if}
		<main id="main" class="panel" tabindex="-1">
			{#if page.data.acting}
				<ActingBar child={page.data.acting} guardianOnly={page.data.guardianOnly} />
			{/if}
			{#if who?.shared}<SharedNotice />{/if}
			<!-- The pressed page's title and skeleton while its data is on the way (nav-shell.ts). -->
			<PageShell>{@render children()}</PageShell>
		</main>
	</div>
	<div class="made">
		{#if !onLive}<StudioCredit tone="frame" />{/if}
	</div>
	<div class="tabs" data-tour-inset="bottom"><HubNav /></div>
</div>
{#if Search}<Search />{/if}
<Landed />
<ShortcutHelp />
{#if who}<MusicBar /><InstallWatch /><PullRefresh /><FramePanels />{/if}
{#if can(page.data.myRoles, 'feedback.send') && !previewing}<FeedbackSheet />{/if}
{#if who && !previewing}<TourHost />{/if}
<ContextMenu />

<style>
	.skip {
		position: absolute;
		left: var(--s-3);
		top: -100px; /* raw-ok: parks the skip link off screen */
		z-index: var(--z-skip);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		font-weight: var(--w-bold);
		box-shadow: var(--e-3);
	}
	.skip:focus {
		top: var(--s-3);
	}
	.app {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		/* The page title's view timeline (`[data-tuck]`, app.css) reaches the top rail. */
		timeline-scope: --page-title;
	}
	.rail-slot,
	.made {
		display: none;
	}
	.mid {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.panel {
		flex: 1;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		min-width: 0;
		outline: none;
		/* clip, not hidden: sticky parts keep working. */
		overflow: clip;
		/* A docked ActionBar or BulkBar (fixed on a phone), or the music bar, never covers the last row. */
		padding-bottom: calc(var(--action-clear) + var(--player-clear));
	}
	.panel > :global(.page-wrap) {
		width: 100%;
	}
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: var(--z-bar);
	}
	/* Fixed strips never cover content (DESIGN.md "Frame"): the tab bar sits in the flow after
	   the page, so the last item always clears it; while scrolling, a field or link that takes
	   focus (or a #target) stops above the bar, the safe area and any live strip, and below
	   the sticky rail from 1024px. */
	/* Below 1024px the header row is sticky too (it holds the tucked page title): sticky page
	   parts sit under it (`--rail-top`), and jumps stop below it. Its height is the tap target
	   plus its padding, never under 56px. */
	:global(html:has([data-app-shell])) {
		--rail-top: max(56px, calc(var(--tap) + 2 * var(--s-2)));
		/* The tab bar without the safe area, until HubNav has measured the real one. */
		--tabbar-h: 57px;
		scroll-padding-top: calc(var(--rail-top) + var(--s-3));
		scroll-padding-bottom: calc(var(--above-bar) + var(--s-3));
	}
	@media (min-width: 1024px) {
		:global(html:has([data-app-shell])) {
			--rail-top: var(--rail-h);
			--tabbar-h: 0px;
			/* Half the strip under the panel: pages that fill the window take off twice this. */
			--frame: var(--s-4);
			scroll-padding-top: calc(var(--rail-h) + var(--s-3));
			scroll-padding-bottom: calc(var(--strip-clear, 0px) + var(--s-3));
		}
	}
	@media (min-width: 1024px) {
		.tabs {
			display: none;
		}

		/* The navy frame, with the page as a panel inside it. */
		.app {
			background: var(--brand-band);
		}
		.mid {
			display: grid;
			grid-template-columns: minmax(0, 1fr) var(--frame-rail);
		}
		.rail-slot {
			display: block;
			grid-area: 1 / 2;
			align-self: start;
			position: sticky;
			top: var(--rail-h);
			max-height: calc(100dvh - var(--rail-h));
		}
		.panel {
			grid-area: 1 / 1;
			margin-left: var(--frame-side);
			border-radius: var(--r-lg);
		}
		.made {
			display: flex;
			align-items: center;
			height: calc(2 * var(--frame));
			padding: 0 var(--gutter);
		}
	}
</style>
