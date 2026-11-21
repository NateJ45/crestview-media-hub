<script lang="ts">
	// The page frame for every area (public hub, team, admin). See docs/DESIGN.md "Frame".
	import SiteHeader from './SiteHeader.svelte';
	import HubNav from './HubNav.svelte';
	import Sidebar from './Sidebar.svelte';
	import type { Snippet } from 'svelte';

	let {
		children,
		area = 'hub',
		who = null
	}: {
		children: Snippet;
		area?: 'hub' | 'team';
		/** The signed-in person, in the team area. */
		who?: { rota: string; role: string } | null;
	} = $props();
</script>

<!-- Phones: navy header on top, the page as a panel with rounded top corners, tab bar
     at the bottom. From 1024px: navy sidebar, and the page as an inset rounded panel
     using the full width. -->
<a href="#main" class="skip">Skip to the page</a>
<div class="app">
	<div class="side-slot"><Sidebar {area} {who} /></div>
	<div class="col">
		<div class="head-slot"><SiteHeader {area} {who} /></div>
		<main id="main" class="panel" tabindex="-1">{@render children()}</main>
		<div class="tabs"><HubNav {area} /></div>
	</div>
</div>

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
		background: var(--bg);
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		min-width: 0;
		outline: none;
		/* Page banners follow the rounded corners; clip (not hidden) keeps sticky working. */
		overflow: clip;
	}
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: 10;
	}
	@media (min-width: 1024px) {
		.app {
			display: grid;
			grid-template-columns: var(--side-w) minmax(0, 1fr);
		}
		.side-slot {
			display: block;
		}
		.head-slot,
		.tabs {
			display: none;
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
