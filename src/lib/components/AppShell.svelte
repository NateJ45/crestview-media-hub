<script lang="ts">
	// The page frame for every area (public hub, team, admin).
	import SiteHeader from './SiteHeader.svelte';
	import HubNav from './HubNav.svelte';
	import Sidebar from './Sidebar.svelte';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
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

<!-- Phones: navy header band on top, tab bar at the bottom.
     From 1024px: a dashboard with a navy sidebar and the page using the full width. -->
<div class="app">
	<div class="side-slot"><Sidebar {area} {who} /></div>
	<div class="col">
		<div class="band">
			{#if area === 'team' && who}
				<header class="team-head">
					<a href="/" class="brand">
						<img src={logo} alt="Crestview Presbyterian Church" width="133" height="32" />
						<span class="brand-team">Media Team</span>
					</a>
					<a href="/my/details" class="tap me" aria-label="My details, signed in as {who.rota}">
						{who.rota.slice(0, 1)}
					</a>
				</header>
			{:else}
				<SiteHeader />
			{/if}
		</div>
		<main class="page">{@render children()}</main>
		<div class="tabs"><HubNav {area} /></div>
	</div>
</div>

<style>
	.app {
		min-height: 100dvh;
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
	.band {
		background: var(--band);
	}
	.team-head {
		height: 64px;
		padding: 0 12px 0 18px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid rgba(255, 255, 255, 0.14);
	}
	.brand {
		display: flex;
		flex-direction: column;
		gap: 2px;
		text-decoration: none;
	}
	.brand img {
		display: block;
		height: 32px;
		width: auto;
	}
	.brand-team {
		font-size: 14px;
		font-weight: 600;
		color: #c7d4ea;
	}
	.me {
		width: 48px;
		height: 48px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.16);
		color: #ffffff;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 18px;
		font-weight: 700;
		text-decoration: none;
	}
	.me:focus-visible,
	.brand:focus-visible {
		outline-color: #ffffff;
	}
	.page {
		flex: 1;
	}
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: 10;
	}
	@media (min-width: 1024px) {
		.app {
			display: grid;
			grid-template-columns: 264px minmax(0, 1fr);
		}
		.side-slot {
			display: block;
		}
		.band,
		.tabs {
			display: none;
		}
	}
</style>
