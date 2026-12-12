<script lang="ts">
	// The top rail of the signed-in areas: status and quick actions, never a second menu (the
	// sidebar and the phone bar own the destinations). From 1024px a slim sticky bar across the
	// top of the page panel; below it, the navy phone header. Left to right: the next-Sunday
	// chip with "I'll be there", Search, the "For you" bell, one quick action ("I can't make
	// it" for the team, "Needs you" for coordinators), the Live or Next lamp on Sundays, the
	// rota sync state (coordinators) and the person's menu. All of it comes from the layout
	// load: the chip with the frame (`railSunday`), the bell, counts and live clock streamed in place
	// (`rail`, frame-stream.svelte.ts railNow), so the bar never changes shape. The header is sticky at every
	// width; as the page title scrolls under it, the title fades into its middle. docs/DESIGN.md
	// "Top rail" and "Title tucks into the rail".
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import Icon from './Icon.svelte';
	import { changed } from '#lib/motion.js';
	import AccountMenu from './AccountMenu.svelte';
	import SyncState from './SyncState.svelte';
	import IconButton from './ui/IconButton.svelte';
	import NoticeBell from './notices/NoticeBell.svelte';
	import ServiceClock from './ServiceClock.svelte';
	import { openSearch } from './wiki/search-state.svelte.js';
	import { hubHome } from '#lib/hub-home.js';
	import { railTitle } from '#lib/page-title.svelte.js';
	import {
		CHIP_HREF,
		badgeCount,
		beThereWords,
		cantHref,
		needsLabel,
		railPlan,
		railWorkspace,
		chipDay,
		sundayChip,
		type RailData
	} from '#lib/top-rail.js';
	import logo from '#lib/assets/media-team-logo-ondark.svg';
	import { railNow } from '#lib/frame-stream.svelte.js';
	import { railTeam } from '#lib/shown-workspace.js';
	import { WORKSPACE_LABELS } from '#lib/team-focus.js';
	import { sem } from '#lib/semantics.js';
	import type { ComponentProps } from 'svelte';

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
	const chip = $derived(data.sunday ? sundayChip(data.sunday) : null);
	const bethere = $derived(
		data.sunday
			? data.sunday.shadow
				? { text: 'Watching', tone: 'neutral' as const }
				: beThereWords(data.sunday.confirmed, data.sunday.here)
			: null
	);
	const adminSide = $derived(workspace === 'admin');

	// The service clock (ServiceClock.svelte) is lit only by the church clock and the service
	// times; the rail just says whether it belongs here and what the person's own job is.
	const clockMine = $derived(
		data.sunday && page.data.sunday?.isoDate === data.sunday.date
			? { role: data.sunday.role, time: data.sunday.time }
			: null
	);
	const onForYou = $derived(path.startsWith('/my/for-you'));

	// Which team you are inside (DESIGN.md "Top rail", "Team workspaces"): on a phone the sidebar's
	// switcher is out of sight, so for someone in two or more workspaces the team's tile and name
	// take the logo's place (the same answer the sidebar shows, shown-workspace.ts). One workspace,
	// or the hub frame: the logo, as before. From 1024px the sidebar says it and this is hidden.
	const team = $derived(
		railTeam(roles, path, preferFor(page.data), (page.data as { navTeam?: string | null }).navTeam)
	);
	const teamSem = $derived(team ? sem(`workspace-${team}`) : null);
</script>

<header class="toprail" data-workspace={workspace} data-tour-inset="top">
	<a
		href={hubHome(roles, path, workspace === 'worship')}
		class="logo"
		class:has-team={!!team}
		aria-label={team
			? `${WORKSPACE_LABELS[team]}, hub home`
			: 'Crestview Media & Worship, hub home'}
		data-launch-target
	>
		{#if team && teamSem}
			<span class="team" data-hue={teamSem.hue} data-team={team}>
				<span class="team-ic" aria-hidden="true">
					<Icon name={teamSem.icon as ComponentProps<typeof Icon>['name']} size={18} />
				</span>
				<span class="team-name">{WORKSPACE_LABELS[team]}</span>
			</span>
		{:else}
			<img src={logo} alt="Crestview Media &amp; Worship" width="133" height="32" />
		{/if}
	</a>

	{#if plan.sync}
		<div class="sync-phone"><SyncState compact /></div>
	{/if}

	{#if plan.chip === 'sunday' && chip && bethere}
		<a
			href={bethere.tone !== 'ok' && !data.sunday?.shadow ? `${CHIP_HREF}#answer` : CHIP_HREF}
			class="chip"
			data-tour="next-sunday"
			class:wide-only={adminSide}
			aria-current={path === CHIP_HREF ? 'page' : undefined}
		>
			<!-- Named by its own words plus a hidden lead-in, never an aria-label, so the words on
			     the chip are in its name for voice control (WCAG 2.5.3). -->
			<span class="visually-hidden">{chip.label.slice(0, chip.label.indexOf(':') + 1)}</span>
			<span class="when">
				<span class="long">{chip.text}</span>
				<span class="brief">{chip.short}</span>
			</span>
			<span class="there" data-tone={bethere.tone} use:changed>
				<Icon name={bethere.tone === 'ok' ? 'check' : 'clock'} size={16} stroke={2.6} />
				<span>{bethere.text}</span>
			</span>
		</a>
	{:else if plan.chip === 'none'}
		<!-- A leader with no job of their own still plans the team's next Sunday (flow audit). -->
		<span class="chip quiet wide-only">
			<span class="when">
				{adminSide && page.data.sunday?.isoDate
					? `Team's next Sunday: ${chipDay(page.data.sunday.isoDate)}`
					: 'No Sundays coming up'}
			</span>
		</span>
	{/if}

	<!-- The page title, once the page header has scrolled under the rail (scroll-driven, app.css
	     and below; DESIGN.md "Title tucks into the rail"). A copy for the eye: the h1 is the title. -->
	<span class="gap">
		{#if railTitle.text}<span class="rail-title" aria-hidden="true">{railTitle.text}</span>{/if}
	</span>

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

	{#if plan.quick === 'cant' && data.sunday && !data.sunday.shadow && path !== CHIP_HREF}
		<a href={cantHref(data.sunday.id)} class="quick press">I can't make it</a>
	{/if}

	{#if plan.lampHref}
		<ServiceClock
			day={page.data.sunday ?? null}
			mine={clockMine}
			live={data.live ?? null}
			href={plan.lampHref}
		/>
	{/if}

	{#if plan.sync}
		<div class="sync-wide"><SyncState compact onLight /></div>
	{/if}

	<div class="me" data-tour="profile-menu"><AccountMenu {who} placement="rail" /></div>
</header>

<style>
	/* Phone: the navy header, as before. Ink and fills are set here so the same markup draws on
	   navy (below 1024px) and on the page surface (from 1024px). */
	.toprail {
		--r-ink: var(--side-ink-strong);
		--r-ink2: var(--side-ink);
		--r-fill: var(--side-on);
		--r-line: var(--side-edge);
		--r-focus: var(--side-focus);
		min-height: 56px;
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		display: flex;
		align-items: center;
		gap: var(--s-2);
		background: var(--chrome);
		color: var(--r-ink);
		view-transition-name: site-header;
		min-width: 0;
		/* Sticky at every width (2026-12-02), so the tucked title stays in sight on a phone. */
		position: sticky;
		top: 0;
		z-index: var(--z-bar);
	}
	.gap {
		flex: 1 1 0;
		min-width: 0;
		align-self: stretch;
		display: flex;
		align-items: center;
		justify-content: center;
		container: railgap / inline-size;
		pointer-events: none;
	}
	/* The tucked title: hidden until the page title has gone under the rail. Driven by the title
	   row's view timeline (`--page-title`, set on `[data-tuck]` in app.css), so it follows the
	   scroll exactly, both ways. Without scroll-driven animations it stays hidden (flat). */
	.rail-title {
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--r-ink);
		opacity: 0;
	}
	@supports (animation-timeline: view()) and (timeline-scope: --page-title) {
		.rail-title {
			animation: rail-title-in linear both;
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
	/* Too narrow to read (a small phone with the chip and the sync state): leave it out. */
	@container railgap (max-width: 79.98px) {
		.rail-title {
			display: none;
		}
	}
	.logo {
		flex: none;
		display: flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--r-ink);
		text-decoration: none;
	}
	.logo img {
		display: block;
		height: 30px;
		width: auto;
	}
	/* The team you are inside, in the logo's place on a phone: the workspace tile and its name. */
	.team {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.team-ic {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--huenav) 24%, transparent);
		color: var(--huenav);
	}
	.team-name {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--r-ink);
		white-space: nowrap;
	}
	a:focus-visible,
	button:focus-visible {
		outline: 3px solid var(--r-focus);
		outline-offset: 2px;
	}

	/* The chip: the next Sunday in one line, "I'll be there" under it on a phone and beside it
	   on a wide screen. A link to My Sundays; "Not yet" is calm, never red. */
	.chip {
		min-width: 0;
		flex: 0 1 auto;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 1px;
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--r-ink);
		text-decoration: none;
		line-height: var(--lh-head);
		transition: background-color var(--dur-1) var(--press);
	}
	a.chip:hover {
		background: var(--r-fill);
	}
	.chip.quiet {
		color: var(--r-ink2);
		font-size: var(--t-sm);
		display: none;
	}
	.when {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.brief {
		display: none;
	}
	.there {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--r-ink2);
		white-space: nowrap;
	}
	.there :global(svg) {
		flex: none;
	}

	.find {
		display: none;
	}
	.kbd {
		margin-left: auto;
		padding: 1px var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--r-fill);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}

	/* IconButtons on the navy header: white, 44px with a finger. */
	.rb {
		position: relative;
		display: inline-flex;
		flex: none;
	}
	.rb :global(.ib) {
		width: var(--tap);
		height: var(--tap);
		color: var(--r-ink);
	}
	.rb :global(.ib:hover) {
		background: var(--r-fill);
		color: var(--r-ink);
	}
	.rb :global(.ib:focus-visible) {
		outline-color: var(--r-focus);
	}
	.quick {
		display: none;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--r-line);
		color: var(--r-ink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--dur-1) var(--press);
	}
	.quick:hover {
		background: var(--r-fill);
	}

	.sync-phone {
		min-width: 0;
		flex: 0 1 auto;
		overflow: hidden;
		padding: 0 var(--s-1);
	}
	.sync-wide,
	.me {
		display: none;
	}
	.sync-wide :global(.word),
	.sync-phone :global(.word) {
		white-space: nowrap;
	}

	/* Phones under 480px: the cross instead of the wordmark, the short date, and the lamp
	   without its link padding. The whole rail still fits at 320px. */
	@media (max-width: 479.98px) {
		/* No separate mark exists: the wordmark's cross is the left 30px of the logo. */
		.logo {
			/* The link is a full 44px target; only the left 30px of the picture shows. */
			width: var(--tap);
		}
		/* The team's tile and name are not cropped: they are what says where you are. */
		.logo.has-team {
			width: auto;
		}
		.logo img {
			flex: none;
			clip-path: inset(0 calc(100% - 30px) 0 0);
		}
		.toprail {
			padding-left: var(--s-3);
		}
		.long {
			display: none;
		}
		.brief {
			display: inline;
		}
	}
	/* The smallest phones (under 360px): the team's tile alone, so the Sunday chip keeps its words.
	   The name is still the link's name (aria-label) for screen readers. */
	@media (max-width: 359.98px) /* raw-ok: the smallest phones; no breakpoint token below 480 */ {
		.team-name {
			display: none;
		}
	}
	/* The chip of someone who also coordinates fits only when there is room; the sync state wins. */
	@media (max-width: 639.98px) {
		.wide-only {
			display: none;
		}
	}
	@media (min-width: 720px) {
		.quick {
			display: inline-flex;
		}
	}

	/* From 1024px: a slim sticky bar on the page surface, across the top of the panel. */
	@media (min-width: 1024px) {
		.toprail {
			--r-ink: var(--ink);
			--r-ink2: var(--ink2);
			--r-fill: var(--sf2);
			--r-line: var(--ln2);
			--r-focus: var(--acc);
			min-height: var(--rail-h);
			padding: 0 var(--gutter);
			gap: var(--s-2);
			container: rail / inline-size;
			background: var(--bg);
			border-bottom: 1px solid var(--ln);
			border-radius: var(--r-lg) var(--r-lg) 0 0;
			box-shadow: 0 0 0 var(--ring-w-1) var(--side-line);
		}
		/* Once the page scrolls under it, a soft shadow lifts the bar off the content, growing
		   over the first 48px of scroll (scroll-driven, no script; flat where unsupported). */
		@supports (animation-timeline: scroll()) {
			.toprail {
				animation: rail-lift linear both;
				animation-timeline: scroll(root block);
				animation-range: 0 48px;
			}
		}
	}
	@keyframes rail-lift {
		from {
			box-shadow: 0 0 0 var(--ring-w-1) var(--side-line);
		}
		to {
			box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
				0 0 0 1px var(--side-line),
				0 6px 16px -10px rgb(0 0 0 / 0.35);
		}
	}
	@media (min-width: 1024px) {
		.logo,
		.sync-phone,
		.find-icon {
			display: none;
		}
		.chip {
			flex-direction: row;
			align-items: center;
			gap: var(--s-3);
			min-height: var(--btn-h);
		}
		.chip.quiet {
			display: flex;
		}
		.wide-only {
			display: flex;
		}
		.long {
			display: inline;
		}
		.brief {
			display: none;
		}
		.there {
			font-size: var(--t-sm);
		}
		.rail-title {
			font-size: var(--t-base);
		}
		.there[data-tone='ok'] {
			color: var(--ok);
		}
		/* The search field look: a quiet well with the Ctrl K hint. */
		.find {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			width: clamp(200px, 18vw, 300px);
			min-height: var(--btn-h);
			padding: 0 var(--s-3);
			border: 0;
			border-radius: var(--r-sm);
			background: var(--sf);
			box-shadow: var(--ring-firm);
			color: var(--ink2);
			font: inherit;
			font-size: var(--t-base);
			cursor: pointer;
			text-align: left;
			transition: box-shadow var(--dur-1) var(--press);
		}
		.find:hover {
			box-shadow: var(--ring-2);
		}
		.rb :global(.ib) {
			width: var(--btn-h);
			height: var(--btn-h);
			color: var(--ink2);
			border-radius: var(--r-sm);
		}
		.rb :global(.ib:hover) {
			background: var(--sf2);
			color: var(--ink);
		}
		.quick {
			background: var(--sf);
		}
		.quick:hover {
			background: var(--sf2);
		}
		.sync-wide,
		.me {
			display: block;
		}
	}
	/* Tight rail (a 1024 to 1360px window): Search folds to its icon, and the chip to the short
	   date, so nothing is cut off mid-word. */
	@container rail (max-width: 1099.98px) {
		.find {
			display: none;
		}
		.find-icon {
			display: inline-flex;
		}
	}
	@container rail (max-width: 899.98px) {
		.long {
			display: none;
		}
		.brief {
			display: inline;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		a.chip,
		.quick,
		.find {
			transition: none;
		}
	}
</style>
