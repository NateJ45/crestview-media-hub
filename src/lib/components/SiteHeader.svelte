<script lang="ts">
	// Phone header on the navy chrome. Public pages: brand plus "For the team", or
	// "My Sundays" for someone signed in (their way back to the team area).
	// Team area: brand plus the signed-in person's initial, linking to My details.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import StatusLamp from './ui/StatusLamp.svelte';
	import { watchPill } from '#lib/service-status.js';
	import { can } from '#lib/capabilities.js';
	import { inAdmin } from '#lib/admin-nav.js';
	import SyncState from './SyncState.svelte';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import { openSearch } from './wiki/search-state.svelte.js';

	let {
		area = 'hub',
		who = null
	}: { area?: 'hub' | 'team'; who?: { rota: string; role: string } | null } = $props();

	const signedIn = $derived(Boolean(page.data.signedIn));

	// On a Sunday morning "For the team" gives way to Watch live: the lamp is lit only by
	// the church clock (service-status.ts), checked every 30 seconds once the page is open.
	let now = $state<Date | null>(null);
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});
	const watch = $derived(now && page.data.sunday ? watchPill(now, page.data.sunday) : null);
</script>

<header class="head">
	<div class="brand">
		<a href="/" class="logo">
			<img src={logo} alt="Crestview Presbyterian Church" width="133" height="32" />
		</a>
		{#if area === 'team' && who && inAdmin(page.url.pathname)}
			<!-- Coordinators: the rota sync state sits where "Media Team" does elsewhere. -->
			<SyncState compact />
		{:else}
			<span class="team">Media Team</span>
		{/if}
	</div>
	{#if area === 'team' && who}
		<div class="right">
			<button type="button" class="tap pill find" data-search-opener onclick={() => openSearch()}>
				<Icon name="search" size={20} />Search
			</button>
			<a
				href={can(page.data.myRoles, 'team.enter') ? '/my/details' : '/admin'}
				class="tap me"
				aria-label={can(page.data.myRoles, 'team.enter')
					? `My details, signed in as ${who.rota}`
					: `Signed in as ${who.rota}`}
			>
				{who.rota.slice(0, 1)}
			</a>
		</div>
	{:else}
		{#if signedIn}
			<a href="/my" class="tap pill mine"><Icon name="calendar" size={18} />My Sundays</a>
		{:else if watch}
			<a href="/watch" class="tap watch" aria-label="{watch.label}, open the live stream">
				<StatusLamp state={watch.state} label={watch.label} />
			</a>
		{:else}
			<a href="/team" class="tap pill">For the team</a>
		{/if}
	{/if}
</header>

<style>
	.head {
		min-height: 56px;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		background: var(--chrome);
		view-transition-name: site-header;
	}
	.brand {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 2px;
		color: #ffffff;
		min-height: var(--tap);
		min-width: 0;
		flex: 1 1 auto;
	}
	.logo {
		color: #ffffff;
		text-decoration: none;
		display: block;
	}
	.brand img {
		display: block;
		height: 30px;
		width: auto;
		max-width: 100%;
		object-fit: contain;
		object-position: left center;
	}
	.team {
		font-size: var(--t-sm);
		font-weight: 600;
		line-height: 1.1;
		color: var(--side-ink);
		padding-left: 2px;
	}
	.right {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex-shrink: 0;
	}
	.find {
		border: 0;
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 700;
		padding: 0 var(--s-3);
		cursor: pointer;
		background: transparent;
		box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.5);
	}
	.pill {
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.14);
		color: #ffffff;
		font-size: var(--t-sm);
		font-weight: 600;
		display: flex;
		align-items: center;
		text-decoration: none;
		white-space: nowrap;
		flex-shrink: 0;
		gap: var(--s-2);
	}
	.watch {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		flex-shrink: 0;
		text-decoration: none;
		border-radius: 6px;
	}
	.mine {
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--side-mark);
		font-weight: 700;
	}
	/* 44px: the phone header is touch-first, like the Search pill beside it. */
	.me {
		width: var(--tap);
		height: var(--tap);
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.16);
		box-shadow: inset 0 0 0 2px var(--side-mark);
		color: #ffffff;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: var(--t-base);
		font-weight: 700;
		text-decoration: none;
	}
	a:focus-visible {
		outline-color: #ffffff;
	}
</style>
