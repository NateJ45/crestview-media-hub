<script lang="ts">
	// The top of the signed-in frame (docs/DESIGN.md "Frame" and "Top rail"), sticky at every width.
	// From 1024px it is the navy bar: the logo, the places as words (`PlaceBar`), search and the
	// person's menu; help, alerts, to-dos and chat are on the right rail (`FrameRail`). On a phone it
	// is a quiet row on the page's own surface: the logo, search, the "For you" bell with a dot and
	// the person; as the page title scrolls under it, the title takes the logo's place ("Title tucks
	// into the rail"). A status shows only when something is wrong (the screen is offline) or a
	// service is live.
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import SyncState from './SyncState.svelte';
	import IconButton from './ui/IconButton.svelte';
	import NoticeBell from './notices/NoticeBell.svelte';
	import ServiceClock from './ServiceClock.svelte';
	import { openSearch } from './wiki/search-state.svelte.js';
	import { hubHome } from '#lib/hub-home.js';
	import { railTitle } from '#lib/page-title.svelte.js';
	import { railPlan, railWorkspace, type RailData } from '#lib/top-rail.js';
	import Logo from './site/Logo.svelte';
	import PlaceBar from './frame/PlaceBar.svelte';
	import { railNow } from '#lib/frame-stream.svelte.js';

	let { who }: { who: { rota: string; role: string; shared?: boolean } } = $props();

	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const now = $derived(railNow(page.data));
	const data = $derived<RailData>(
		now ?? {
			hasSundays: false,
			sunday: null,
			forYou: 0,
			needs: null
		}
	);
	const workspace = $derived(railWorkspace(roles, path));
	const plan = $derived(railPlan(roles, workspace, data));

	// The service clock (ServiceClock.svelte) draws only while a service is live.
	const clockMine = $derived(
		data.sunday && page.data.sunday?.isoDate === data.sunday.date
			? { role: data.sunday.role, time: data.sunday.time }
			: null
	);
	const onForYou = $derived(path.startsWith('/my/for-you'));
</script>

<header class="toprail" data-workspace={workspace} data-tour-inset="top">
	<!-- The logo on a phone, and the page title once the page header has scrolled under the row
	     (scroll-driven, app.css and below; DESIGN.md "Title tucks into the rail"). The title is a
	     copy for the eye: the h1 is the title. -->
	<span class="gap" class:titled={!!railTitle.text}>
		<a
			href={hubHome(roles, path, workspace === 'worship')}
			class="logo"
			aria-label="Crestview Media & Worship, hub home"
			data-launch-target
		>
			<Logo height={32} />
		</a>
		{#if railTitle.text}<span class="rail-title" aria-hidden="true">{railTitle.text}</span>{/if}
	</span>

	<div class="bar-places"><PlaceBar shared={who.shared} /></div>

	{#if plan.sync}<span class="sync"><SyncState /></span>{/if}

	{#if plan.lampHref}
		<ServiceClock
			day={page.data.sunday ?? null}
			mine={clockMine}
			live={data.live ?? null}
			href={plan.lampHref}
		/>
	{/if}

	<!-- Search: a field from 1024px, an icon below it. -->
	<button
		type="button"
		class="find"
		data-search-opener
		data-tour="search"
		onclick={() => openSearch()}
	>
		<Icon name="search" size={20} />
		<span class="find-word">Search</span>
		<span class="kbd" aria-hidden="true">Ctrl K</span>
	</button>
	<span class="rb find-icon" data-tour="search">
		<IconButton icon="search" label="Search" data-search-opener onclick={() => openSearch()} />
	</span>

	{#if plan.bell}
		<span class="rb bell" data-tour="bell">
			<NoticeBell
				count={data.forYou}
				items={data.notices ?? []}
				current={onForYou}
				pending={now?.pending ?? false}
			/>
		</span>
	{/if}

	<div class="me" data-tour="profile-menu"><AccountMenu {who} /></div>
</header>

<style>
	/* Phone: no header bar, a row of the page itself (`--page`, so it is dark in the dark theme
	   and dim in the booth). Sticky, so content passes under an opaque row and the tucked title
	   stays in sight. */
	.toprail {
		min-height: 56px;
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		display: flex;
		align-items: center;
		gap: var(--s-h);
		background: var(--page);
		color: var(--ink);
		view-transition-name: site-header;
		border-bottom: 1px solid transparent;
		min-width: 0;
		position: sticky;
		top: 0;
		z-index: var(--z-bar);
	}
	/* Once the page scrolls under it, a hairline parts the row from the content, growing over the
	   first 48px of scroll (scroll-driven, no script; none where unsupported). */
	@supports (animation-timeline: scroll()) {
		.toprail {
			animation: rail-lift linear both;
			animation-timeline: scroll(root block);
			animation-range: 0 48px;
		}
	}
	@keyframes rail-lift {
		from {
			border-bottom-color: transparent;
		}
		to {
			border-bottom-color: var(--ln);
		}
	}
	/* The logo and the tucked title share one cell, so one takes the other's place. */
	.gap {
		flex: 1 1 0;
		min-width: 0;
		align-self: stretch;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		align-items: center;
		container: railgap / inline-size;
	}
	.logo,
	.rail-title {
		grid-area: 1 / 1;
		min-width: 0;
		overflow: hidden;
	}
	.rail-title {
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-sm);
	}
	/* The logo keeps its shape and gives way with the room (a 320px phone, Large text, a live
	   service in the row); with no room for the name, the church's mark alone stands for it. */
	.logo {
		--logo-fit: min(2rem, calc(100cqi * 53 / 220));
		justify-self: start;
		display: flex;
		align-items: center;
		min-height: var(--tap);
		max-width: 100%;
		color: var(--ink);
		text-decoration: none;
	}
	@container railgap (max-width: 95.98px) /* raw-ok: under this the logo's small line is unreadable */ {
		.logo {
			--logo-fit: 2rem;
			max-width: calc(2rem * 54 / 53); /* raw-ok: the mark's share of the logo */
		}
	}
	/* The tucked title: hidden until the page title has gone under the row. Driven by the title
	   row's view timeline (`--page-title`, set on `[data-tuck]` in app.css), so it follows the
	   scroll exactly, both ways. Without scroll-driven animations it stays hidden (flat). */
	.rail-title {
		font-weight: var(--w-semi);
		color: var(--ink);
		opacity: 0;
		pointer-events: none;
	}
	@supports (animation-timeline: view()) and (timeline-scope: --page-title) {
		.rail-title {
			animation: rail-title-in linear both;
			animation-timeline: --page-title;
			animation-range: exit 35% exit 100%;
		}
		/* On a phone the logo makes way for it. A focused link is always shown. */
		.titled .logo:not(:focus-visible) {
			animation: rail-name-out linear both;
			animation-timeline: --page-title;
			animation-range: exit 35% exit 100%;
		}
	}
	@keyframes rail-title-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes rail-name-out {
		to {
			opacity: 0;
		}
	}
	a:focus-visible,
	button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}

	.find,
	.bar-places {
		display: none;
	}
	.kbd {
		margin-left: auto;
		white-space: nowrap;
		padding: 1px var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--brand-band-hover);
		font-size: var(--t-xs);
	}

	/* The corner icons: quiet, 44px with a finger. */
	.rb {
		position: relative;
		display: inline-flex;
		flex: none;
	}
	.rb :global(.ib) {
		width: var(--tap);
		height: var(--tap);
		color: var(--ink2);
	}
	.rb :global(.ib:hover) {
		background: var(--sf2);
		color: var(--ink);
	}
	.rb :global(.ib[aria-current='page']) {
		background: var(--accbg);
		color: var(--acc);
	}
	.me {
		flex: none;
		display: flex;
	}

	/* From 1024px: the top of the navy frame. */
	@media (min-width: 1024px) {
		.toprail {
			height: var(--rail-h);
			min-height: 0;
			padding: 0 var(--s-1h) 0 var(--gutter);
			gap: var(--s-3);
			border: 0;
			background: var(--brand-band);
			color: var(--brand-band-ink);
			animation: none;
		}
		/* The page is a panel inside the frame: its top corners stay round while it scrolls under
		   the bar. */
		.toprail::before,
		.toprail::after {
			content: '';
			position: absolute;
			top: 100%;
			width: var(--r-lg);
			height: var(--r-lg);
			pointer-events: none;
		}
		.toprail::before {
			left: var(--frame-side);
			background: radial-gradient(
				circle at 100% 100%,
				transparent calc(var(--r-lg) - 0.5px),
				var(--brand-band) var(--r-lg)
			);
		}
		.toprail::after {
			right: var(--frame-rail);
			background: radial-gradient(
				circle at 0 100%,
				transparent calc(var(--r-lg) - 0.5px),
				var(--brand-band) var(--r-lg)
			);
		}
		.gap {
			display: flex;
			flex: none;
			container: none;
		}
		.logo {
			--logo-fit: 2rem;
			color: var(--brand-band-ink);
		}
		.titled .logo:not(:focus-visible) {
			animation: none;
		}
		.rail-title,
		.find-icon,
		.bell {
			display: none;
		}
		.bar-places {
			display: block;
			margin-right: auto;
		}
		/* The offline notice keeps the page's own colours, on a chip of the page. */
		.sync:has(:global(.word)) {
			padding: var(--s-1) var(--s-2);
			border-radius: var(--r-sm);
			background: var(--sf);
		}
		.find {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			flex: 0 1 15rem;
			min-width: 0;
			min-height: var(--btn-h);
			padding: 0 var(--s-3);
			border: 0;
			border-radius: var(--r-sm);
			background: var(--brand-band-well);
			box-shadow: inset 0 0 0 var(--ring-w-1) var(--brand-band-firm);
			color: var(--brand-band-ink2);
			font: inherit;
			font-size: var(--t-sm);
			cursor: pointer;
			text-align: left;
			transition: box-shadow var(--dur-1) var(--press);
		}
		.find-word {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.find:hover {
			box-shadow: inset 0 0 0 var(--ring-w-1) var(--brand-band-ink);
		}
		.toprail a:focus-visible,
		.toprail button:focus-visible,
		.me :global(.who:focus-visible) {
			outline-color: var(--brand-band-ink);
		}
		.me :global(.who:hover),
		.me :global(.who[aria-expanded='true']) {
			background: var(--brand-band-hover);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.find {
			transition: none;
		}
	}
</style>
