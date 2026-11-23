<script lang="ts">
	// The frame of the signed-in areas (/my and /admin). See docs/DESIGN.md "Frame": from
	// 1024px a navy sidebar and an inset page panel; on phones a navy header, the page and a
	// bottom tab bar. The public pages use site/PublicShell instead.
	import SiteHeader from './SiteHeader.svelte';
	import HubNav from './HubNav.svelte';
	import Sidebar from './Sidebar.svelte';
	import WikiSearch from './wiki/WikiSearch.svelte';
	import SharedNotice from './SharedNotice.svelte';
	import ShortcutHelp from './ShortcutHelp.svelte';
	import type { Snippet } from 'svelte';

	let {
		children,
		who = null
	}: {
		children: Snippet;
		/** The signed-in person. `shared`: signed in on a shared computer. */
		who?: { rota: string; role: string; shared?: boolean } | null;
	} = $props();
</script>

<a href="#main" class="skip">Skip to the page</a>
<div class="app">
	<div class="side-slot"><Sidebar {who} /></div>
	<div class="col">
		<div class="head-slot"><SiteHeader {who} /></div>
		<main id="main" class="panel" tabindex="-1">
			{#if who?.shared}<SharedNotice />{/if}
			{@render children()}
		</main>
		<div class="tabs"><HubNav /></div>
	</div>
</div>
<WikiSearch />
<ShortcutHelp />

<style>
	.skip {
		position: absolute;
		left: 12px;
		top: -100px;
		z-index: 50;
		padding: 12px 18px;
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		font-weight: 700;
		box-shadow: var(--e-3);
	}
	.skip:focus {
		top: 12px;
	}
	.app {
		min-height: 100dvh;
		background: var(--chrome);
	}
	.side-slot {
		display: none;
	}
	.col {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.panel {
		flex: 1;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		min-width: 0;
		outline: none;
		/* Page banners follow the rounded corners; clip (not hidden) keeps sticky working. */
		overflow: clip;
	}
	.panel > :global(.page-wrap) {
		width: 100%;
	}
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: 10;
	}
	@media (min-width: 1024px) {
		.head-slot,
		.tabs {
			display: none;
		}

		/* Sidebar and an inset panel. */
		.app {
			display: grid;
			grid-template-columns: var(--side-w) minmax(0, 1fr);
		}
		.side-slot {
			display: block;
		}
		.col {
			padding: var(--frame) var(--frame) var(--frame) 0;
		}
		.panel {
			border-radius: var(--r-lg);
			box-shadow: 0 0 0 1px var(--side-line);
		}
	}
</style>
