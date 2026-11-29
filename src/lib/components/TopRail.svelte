<script lang="ts">
	// The top rail of the signed-in areas: status and quick actions, never a second menu (the
	// sidebar and the phone bar own the destinations). From 1024px a slim sticky bar across the
	// top of the page panel; below it, the navy phone header. Left to right: the next-Sunday
	// chip with "I'll be there", Search, the "For you" bell, one quick action ("I can't make
	// it" for the team, "Needs you" for coordinators), the Live or Next lamp on Sundays, the
	// rota sync state (coordinators) and the person's menu. All of it comes from the layout
	// load (`page.data.rail`), so it is drawn whole with the page. docs/DESIGN.md "Top rail".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import SyncState from './SyncState.svelte';
	import IconButton from './ui/IconButton.svelte';
	import StatusLamp from './ui/StatusLamp.svelte';
	import { openSearch } from './wiki/search-state.svelte.js';
	import { hubHome } from '#lib/hub-home.js';
	import { serviceStatus } from '#lib/service-status.js';
	import {
		CHIP_HREF,
		badgeCount,
		bellLabel,
		beThereWords,
		cantHref,
		needsLabel,
		railPlan,
		railWorkspace,
		sundayChip,
		type RailData
	} from '#lib/top-rail.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';

	let { who }: { who: { rota: string; role: string } } = $props();

	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const data = $derived<RailData>(
		(page.data as { rail?: RailData }).rail ?? {
			hasSundays: false,
			sunday: null,
			forYou: 0,
			needs: null
		}
	);
	const workspace = $derived(railWorkspace(roles, path));
	const plan = $derived(railPlan(roles, workspace, data));
	const chip = $derived(data.sunday ? sundayChip(data.sunday) : null);
	const bethere = $derived(data.sunday ? beThereWords(data.sunday.confirmed) : null);
	const adminSide = $derived(workspace === 'admin');

	// The lamp is lit only by the church clock and the service times (service-status.ts): Live
	// or Next on the Sunday itself, nothing on other days. Checked every 30 seconds.
	let now = $state(new Date());
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});
	const lamp = $derived.by(() => {
		const day = page.data.sunday;
		if (!plan.lampHref || !day) return null;
		const s = serviceStatus(now, day);
		return s.state === 'off' ? null : s.state;
	});
	const onForYou = $derived(path.startsWith('/my/for-you'));
</script>

<header class="toprail" data-workspace={workspace}>
	<a href={hubHome(roles, path)} class="logo" aria-label="Media Team, hub home">
		<img src={logo} alt="Crestview Presbyterian Church" width="133" height="32" />
	</a>

	{#if plan.sync}
		<div class="sync-phone"><SyncState compact /></div>
	{/if}

	{#if plan.chip === 'sunday' && chip && bethere}
		<a
			href={CHIP_HREF}
			class="chip"
			class:wide-only={adminSide}
			aria-label="{chip.label}. {bethere.text}."
			aria-current={path === CHIP_HREF ? 'page' : undefined}
		>
			<span class="when">
				<span class="long">{chip.text}</span>
				<span class="brief">{chip.short}</span>
			</span>
			<span class="there" data-tone={bethere.tone}>
				<Icon name={bethere.tone === 'ok' ? 'check' : 'clock'} size={16} stroke={2.6} />
				<span>{bethere.text}</span>
			</span>
		</a>
	{:else if plan.chip === 'none'}
		<span class="chip quiet wide-only"><span class="when">No Sundays coming up</span></span>
	{/if}

	<span class="gap"></span>

	<button type="button" class="find" data-search-opener onclick={() => openSearch()}>
		<Icon name="search" size={20} />
		<span class="find-word">Search</span>
		<span class="kbd" aria-hidden="true">Ctrl K</span>
	</button>
	<span class="rb find-icon">
		<IconButton icon="search" label="Search" data-search-opener onclick={() => openSearch()} />
	</span>

	{#if plan.bell}
		<span class="rb bell">
			<IconButton
				icon="bell"
				label={bellLabel(data.forYou)}
				href="/my/for-you"
				aria-current={onForYou ? 'page' : undefined}
			/>
			{#if data.forYou > 0}
				<span class="badge" aria-hidden="true">{badgeCount(data.forYou)}</span>
			{/if}
		</span>
	{/if}

	{#if plan.quick === 'cant' && data.sunday}
		<a href={cantHref(data.sunday.id)} class="quick">I can't make it</a>
	{:else if plan.quick === 'needs' && data.needs !== null}
		<a href="/admin" class="quick" aria-label={needsLabel(data.needs)}>
			Needs you{#if data.needs > 0}<span class="count" aria-hidden="true">
					{badgeCount(data.needs)}
				</span>{/if}
		</a>
	{/if}

	{#if lamp && plan.lampHref}
		<a
			href={plan.lampHref}
			class="lamp-link"
			aria-label={lamp === 'live' ? 'Live now' : 'Next service'}
		>
			<StatusLamp state={lamp} />
		</a>
	{/if}

	{#if plan.sync}
		<div class="sync-wide"><SyncState compact onLight /></div>
	{/if}

	<div class="me"><AccountMenu {who} placement="rail" /></div>
</header>

<style>
	/* Phone: the navy header, as before. Ink and fills are set here so the same markup draws on
	   navy (below 1024px) and on the page surface (from 1024px). */
	.toprail {
		--r-ink: #ffffff;
		--r-ink2: var(--side-ink);
		--r-fill: rgba(255, 255, 255, 0.14);
		--r-line: rgba(255, 255, 255, 0.45);
		--r-focus: #ffffff;
		min-height: 56px;
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		display: flex;
		align-items: center;
		gap: var(--s-2);
		background: var(--chrome);
		color: var(--r-ink);
		view-transition-name: site-header;
		min-width: 0;
	}
	.gap {
		flex: 1 1 0;
		min-width: 0;
	}
	.logo {
		flex: none;
		display: flex;
		align-items: center;
		min-height: var(--tap);
		color: #ffffff;
		text-decoration: none;
	}
	.logo img {
		display: block;
		height: 30px;
		width: auto;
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
		line-height: 1.2;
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
		font-weight: 700;
	}
	.brief {
		display: none;
	}
	.there {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: var(--t-xs);
		font-weight: 600;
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
		padding: 1px 7px;
		border-radius: 6px;
		background: var(--r-fill);
		font-size: var(--t-xs);
		font-weight: 600;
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
		color: #ffffff;
	}
	.rb :global(.ib:hover) {
		background: var(--r-fill);
		color: #ffffff;
	}
	.rb :global(.ib:focus-visible) {
		outline-color: var(--r-focus);
	}
	.badge,
	.count {
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: var(--r-pill);
		background: #ffffff;
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: 700;
		line-height: 18px;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	/* Dark theme: --acc is the light sky, so the badge flips to the sky with navy ink. */
	.badge {
		position: absolute;
		top: 2px;
		right: 0;
		pointer-events: none;
		box-shadow: 0 0 0 2px var(--chrome);
	}

	.quick {
		display: none;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 2px var(--r-line);
		color: var(--r-ink);
		font-size: var(--t-sm);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--dur-1) var(--press);
	}
	.quick:hover {
		background: var(--r-fill);
	}
	.lamp-link {
		flex: none;
		display: inline-flex;
		border-radius: 6px;
		text-decoration: none;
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
			width: 30px;
			overflow: hidden;
		}
		.logo img {
			flex: none;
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
	/* The chip of someone who also coordinates fits only when there is room; the sync state wins. */
	@media (max-width: 639.98px) {
		.wide-only {
			display: none;
		}
	}
	@media (min-width: 700px) {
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
			position: sticky;
			top: 0;
			z-index: 12;
			min-height: var(--rail-h);
			padding: 0 var(--gutter);
			gap: var(--s-2);
			container: rail / inline-size;
			background: var(--bg);
			border-bottom: 1px solid var(--ln);
			border-radius: var(--r-lg) var(--r-lg) 0 0;
			box-shadow: 0 0 0 1px var(--side-line);
		}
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
			border-radius: var(--r-md);
			background: var(--sf);
			box-shadow: inset 0 0 0 1px var(--ln2);
			color: var(--ink2);
			font: inherit;
			font-size: var(--t-base);
			cursor: pointer;
			text-align: left;
			transition: box-shadow var(--dur-1) var(--press);
		}
		.find:hover {
			box-shadow: inset 0 0 0 2px var(--ln2);
		}
		.rb :global(.ib) {
			width: var(--btn-h);
			height: var(--btn-h);
			color: var(--ink2);
			border-radius: var(--r-md);
		}
		.rb :global(.ib:hover) {
			background: var(--sf2);
			color: var(--ink);
		}
		.badge {
			background: var(--btn);
			color: var(--btnink);
			box-shadow: 0 0 0 2px var(--bg);
		}
		.count {
			background: var(--btn);
			color: var(--btnink);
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
