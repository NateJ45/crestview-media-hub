<script lang="ts">
	// The page frame for every area. See docs/DESIGN.md "Frame".
	// area="hub": the public pages. A top bar from 1024px, the page full bleed under it and a
	// footer; no sidebar, so it reads as a site, not a back office.
	// area="team": the signed-in areas (/my and /admin). Navy sidebar and an inset page panel.
	// Phones are the same in both: navy header, the page, a bottom tab bar.
	import SiteHeader from './SiteHeader.svelte';
	import SiteFooter from './SiteFooter.svelte';
	import HubNav from './HubNav.svelte';
	import Sidebar from './Sidebar.svelte';
	import TopNav from './TopNav.svelte';
	import WikiSearch from './wiki/WikiSearch.svelte';
	import SharedNotice from './SharedNotice.svelte';
	import ShortcutHelp from './ShortcutHelp.svelte';
	import type { Snippet } from 'svelte';

	let {
		children,
		area = 'hub',
		who = null
	}: {
		children: Snippet;
		area?: 'hub' | 'team';
		/** The signed-in person, in the team area. `shared`: signed in on a shared computer. */
		who?: { rota: string; role: string; shared?: boolean } | null;
	} = $props();
</script>

<a href="#main" class="skip">Skip to the page</a>
<div class="app" class:team={area === 'team'} class:hub={area === 'hub'}>
	{#if area === 'team'}
		<div class="side-slot"><Sidebar {who} /></div>
	{:else}
		<div class="top-slot"><TopNav /></div>
	{/if}
	<div class="col">
		<div class="head-slot"><SiteHeader {area} {who} /></div>
		<main id="main" class="panel" tabindex="-1">
			{#if area === 'team' && who?.shared}<SharedNotice />{/if}
			{@render children()}
			{#if area === 'hub'}<SiteFooter />{/if}
		</main>
		<div class="tabs"><HubNav {area} /></div>
	</div>
</div>
{#if area === 'team'}<WikiSearch />{/if}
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
	.side-slot,
	.top-slot {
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
	/* The footer sits at the foot of a short page, not straight under its content. */
	.panel > :global(.foot) {
		margin-top: auto;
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

		/* Signed-in areas: sidebar and an inset panel. */
		.team {
			display: grid;
			grid-template-columns: var(--side-w) minmax(0, 1fr);
		}
		.side-slot {
			display: block;
		}
		.team .col {
			padding: var(--frame) var(--frame) var(--frame) 0;
		}
		.team .panel {
			border-radius: var(--r-lg);
			box-shadow: 0 0 0 1px var(--side-line);
		}

		/* Public pages: the bar on top, the page edge to edge under it. Reading content
		   keeps to --public-max in the middle; heroes and bands run the full width. */
		.top-slot {
			display: block;
			position: sticky;
			top: 0;
			z-index: 20;
		}
		.hub .col {
			min-height: calc(100dvh - var(--top-h));
		}
		.hub .panel {
			border-radius: 0;
		}
		.hub .panel > :global(.page-wrap) {
			max-width: var(--public-max);
			margin-inline: auto;
			padding: var(--s-10) var(--public-pad) var(--s-12);
			gap: var(--s-8);
		}
	}
</style>
