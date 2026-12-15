<script lang="ts">
	// The top rail of the signed-in areas: the corner icons, never a second menu (the sidebar and
	// the phone bar own the destinations). It is silent (DESIGN.md "Top rail"): search, chat with
	// its unread number, the "For you" bell with a dot, the person's menu; a status only when
	// something is wrong (the screen is offline) or a service is live. On a phone it is not a
	// header bar: a row on the page's own surface, the team's name at its start. From 1024px the
	// search field sits at the start and the icons at the end. The row is sticky at every width;
	// as the page title scrolls under it, the title takes the name's place (or the middle).
	// docs/DESIGN.md "Top rail" and "Title tucks into the rail".
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import Icon from './Icon.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import SyncState from './SyncState.svelte';
	import IconButton from './ui/IconButton.svelte';
	import NoticeBell from './notices/NoticeBell.svelte';
	import ServiceClock from './ServiceClock.svelte';
	import { openSearch } from './wiki/search-state.svelte.js';
	import { hubHome } from '#lib/hub-home.js';
	import { railTitle } from '#lib/page-title.svelte.js';
	import { badgeCount, railPlan, railWorkspace, type RailData } from '#lib/top-rail.js';
	import { can } from '#lib/capabilities.js';
	import { frameValue, railNow } from '#lib/frame-stream.svelte.js';
	import { railTeam } from '#lib/shown-workspace.js';
	import { WORKSPACE_LABELS } from '#lib/team-focus.js';

	let { who }: { who: { rota: string; role: string } } = $props();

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
	const workspace = $derived(railWorkspace(roles, path, preferFor(page.data)));
	const plan = $derived(railPlan(roles, workspace, data));

	// The service clock (ServiceClock.svelte) draws only while a service is live.
	const clockMine = $derived(
		data.sunday && page.data.sunday?.isoDate === data.sunday.date
			? { role: data.sunday.role, time: data.sunday.time }
			: null
	);
	const onForYou = $derived(path.startsWith('/my/for-you'));

	// Chat keeps a place on every screen: its icon here, with the unread number.
	const chatOn = $derived(
		(page.data as { chatOn?: boolean }).chatOn === true && can(roles, 'chat.read')
	);
	const chatUnread = $derived(Number(frameValue<number>(page.data, 'chatUnread') ?? 0));
	const chatLabel = $derived(chatUnread > 0 ? `Chat, ${chatUnread} unread` : 'Chat');

	// Which team you are inside (DESIGN.md "Team workspaces"): on a phone the sidebar's switcher is
	// out of sight, so for someone in two or more workspaces the team's name starts the row (the
	// same answer the sidebar shows, shown-workspace.ts). Otherwise the church team's name.
	const team = $derived(
		railTeam(roles, path, preferFor(page.data), (page.data as { navTeam?: string | null }).navTeam)
	);
</script>

<header class="toprail" data-workspace={workspace} data-tour-inset="top">
	<!-- Search: a field from 1024px, an icon in the corner below it. -->
	<button
		type="button"
		class="find"
		data-search-opener
		data-tour="search"
		onclick={() => openSearch()}
	>
		<Icon name="search" size={20} />
		<span class="find-word">Find a page, a person, a guide</span>
		<span class="kbd" aria-hidden="true">Ctrl K</span>
	</button>

	<!-- The name on a phone, and the page title once the page header has scrolled under the row
	     (scroll-driven, app.css and below; DESIGN.md "Title tucks into the rail"). The title is a
	     copy for the eye: the h1 is the title. -->
	<span class="gap" class:titled={!!railTitle.text}>
		<a
			href={hubHome(roles, path, workspace === 'worship')}
			class="logo"
			aria-label={team
				? `${WORKSPACE_LABELS[team]}, hub home`
				: 'Crestview Media & Worship, hub home'}
			data-launch-target
		>
			{#if team}
				<span class="team" data-team={team}>{WORKSPACE_LABELS[team]}</span>
			{:else}
				<span class="long">Crestview Media &amp; Worship</span><span class="brief">Crestview</span>
			{/if}
		</a>
		{#if railTitle.text}<span class="rail-title" aria-hidden="true">{railTitle.text}</span>{/if}
	</span>

	{#if plan.sync}<SyncState />{/if}

	{#if plan.lampHref}
		<ServiceClock
			day={page.data.sunday ?? null}
			mine={clockMine}
			live={data.live ?? null}
			href={plan.lampHref}
		/>
	{/if}

	<span class="rb find-icon" data-tour="search">
		<IconButton icon="search" label="Search" data-search-opener onclick={() => openSearch()} />
	</span>

	{#if chatOn}
		<span class="rb chat">
			<IconButton
				icon="chat"
				label={chatLabel}
				href="/my/chat"
				aria-current={path.startsWith('/my/chat') ? 'page' : undefined}
			/>
			{#if chatUnread > 0}
				<span class="unread" aria-hidden="true">{badgeCount(chatUnread)}</span>
			{/if}
		</span>
	{/if}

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

	<div class="me" data-tour="profile-menu"><AccountMenu {who} placement="rail" /></div>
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
	/* The name and the tucked title share one cell, so one takes the other's place. */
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
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-sm);
	}
	.logo {
		display: block;
		min-height: var(--tap);
		line-height: var(--tap);
		color: var(--ink2);
		text-decoration: none;
	}
	.brief {
		display: none;
	}
	@container railgap (max-width: 189.98px) /* raw-ok: the width the full name needs */ {
		.long {
			display: none;
		}
		.brief {
			display: inline;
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
		/* On a phone the name makes way for it. A focused link is always shown. */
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

	.find {
		display: none;
	}
	.kbd {
		margin-left: auto;
		padding: 1px var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--sf2);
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
	/* Chat's unread number: the one count in the corner (alerts are a dot). */
	.unread {
		position: absolute;
		top: 0;
		right: calc(var(--s-h) * -1);
		min-width: 18px;
		height: 18px;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		box-shadow: 0 0 0 var(--ring-w-2) var(--page);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: 18px; /* raw-ok: one line centred in the 18px badge */
		text-align: center;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	.me {
		flex: none;
		display: flex;
	}

	/* From 1024px: the search field, then the icons at the far end, on the page surface. */
	@media (min-width: 1024px) {
		.toprail {
			min-height: var(--rail-h);
			padding: 0 var(--gutter);
			gap: var(--s-2);
		}
		.logo,
		.find-icon {
			display: none;
		}
		.rail-title {
			justify-self: center;
			max-width: 100%;
			font-size: var(--t-base);
		}
		.find {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			width: clamp(240px, 26vw, 320px);
			min-height: var(--btn-h);
			padding: 0 var(--s-3);
			border: 0;
			border-radius: var(--r-sm);
			background: var(--sf);
			box-shadow: var(--ring-firm);
			color: var(--ink2);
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
			box-shadow: var(--ring-2);
		}
		.rb :global(.ib) {
			width: var(--btn-h);
			height: var(--btn-h);
			border-radius: var(--r-sm);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.find {
			transition: none;
		}
	}
</style>
