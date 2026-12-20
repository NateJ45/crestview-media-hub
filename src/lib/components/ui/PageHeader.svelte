<script lang="ts">
	// The top of every page, drawn on a fixed grid so nothing wraps raggedly:
	//
	//   "‹ Parent" back link (`back`, or a breadcrumb's last entry)  (optional)
	//   [tile]  Title (?)                         [actions]  the title row
	//           one meta line: status, badges, lede          ONE line, never two
	//   tabs                                                  (optional)
	//   "New here?" tour strip                                its own row, under the header
	//
	// The help "?" always sits right after the title. `status` (state: "12 people on the rota")
	// leads the meta line; a `lede` (what the page is for) follows it on the same line, muted,
	// and ends in an ellipsis on a wide screen rather than wrapping. One h1 per page.
	// Phone first (DESIGN.md "Phone kit", "Phone page header"): `primary` is the page's one job.
	// Below 640px it is not in the header at all: it docks in an `ActionBar` by the thumb; from
	// 640px it is the one filled button at the right of the title row. `menu` is everything
	// else, behind one round "More" button on a phone and a worded "More" from 640px. On a
	// phone the back row is a round chevron and the parent's name (wider, a plain chevron), the
	// title holds two lines,
	// and the meta line is the status or, with none, the lede: never both. The `actions`
	// snippet is for wide screens and older pages: it still drops under the meta line on a phone.
	// One h1 per page. Signed-in pages (/my, /admin, /wiki, /welcome, /worship-team) set
	// the title in the hub sans (Geist in the app, Figtree on public pages) (`serif` is an opt-in no page uses).
	// The title row tucks into the top rail as the page scrolls (`tuck`, DESIGN.md "Title tucks
	// into the rail"); `data-vt-detail` is where a tapped card lands ("Card opens into its page").
	// docs/DESIGN.md "Page header".
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import IconTile from './IconTile.svelte';
	import StatusChip from './StatusChip.svelte';
	import BackLink from './BackLink.svelte';
	import ActionBar from './ActionBar.svelte';
	import ActionButton from './ActionButton.svelte';
	import Menu from './Menu.svelte';
	import type { Action, MenuItem } from './action.js';
	import TourSlot from '../tours/TourSlot.svelte';
	import { semKeyNear } from '#lib/semantics.js';
	import { tuck } from '#lib/page-title.svelte.js';

	let {
		title,
		lede,
		back,
		breadcrumb,
		status,
		meta,
		actions,
		primary,
		menu,
		phoneMenu,
		phoneLede = true,
		tabs,
		below,
		serif,
		sem,
		team
	}: {
		title: string;
		/** What the page is for, in one short sentence. Shares the meta line with `status`. */
		lede?: string;
		back?: { href: string; label: string };
		/** Parent pages, nearest last. Only the nearest is drawn, as the one "‹ Parent" link. */
		breadcrumb?: { href: string; label: string }[];
		/** One short line of state under the title ("12 volunteers, 2 away"). */
		status?: string;
		/** Badges or the date beside the status, on the meta line. */
		meta?: Snippet;
		/** Wide screens and older pages. New pages use `primary` and `menu`. */
		actions?: Snippet;
		/** The page's one job: docked by the thumb on a phone, filled at the right from 640px. */
		primary?: Action;
		/** Everything else, behind one "More". Anything that removes goes last, marked `danger`. */
		menu?: MenuItem[];
		/** What the wide header shows as buttons in `actions`: on a phone these join the title row's
		 *  "More" instead, and the actions row is not drawn there. */
		phoneMenu?: MenuItem[];
		/** false: a phone leaves the lede out, so the page's hero comes first (the overview). */
		phoneLede?: boolean;
		tabs?: Snippet;
		/** A quiet line that belongs to the header, under it and above the tour strip (the daily verse). */
		below?: Snippet;
		/** Newsreader title. Off everywhere by default: Newsreader is for quotations only (DESIGN.md "Type"). */
		serif?: boolean;
		/** A key in #lib/semantics.ts for the tile beside the title. Default, in the signed-in
		 *  areas: this page's own, else its nearest parent's, so every header there has a tile.
		 *  `null`: no tile, only for a header that carries a person's avatar instead. */
		sem?: string | null;
		/** The team this page is for, on its own line over the title (DESIGN.md "Which team a page
		 *  is for"): AdminHeader passes it for someone in two or more workspaces. */
		team?: 'av' | 'creative' | 'worship' | null;
	} = $props();

	const signedIn = $derived(
		/^\/(my|admin|wiki|welcome|worship-team|search)(\/|$)/.test(page.url.pathname)
	);
	const useSerif = $derived(serif ?? false);
	// The Academy and This Sunday draw their own headers.
	const tile = $derived(
		sem === null
			? null
			: (sem ??
					(signedIn && !/^\/my\/(learn|schedule\/\d)/.test(page.url.pathname)
						? semKeyNear(page.url.pathname)
						: null))
	);
	const hasMeta = $derived(!!(status || meta || lede));
	// The whole meta line, for the tooltip when the wide screen cuts it short.
	const metaWords = $derived([status, lede].filter(Boolean).join('. '));
	// Anything that removes or gives up sits last in the menu.
	const menuItems = $derived(
		menu?.length ? [...menu.filter((m) => !m.danger), ...menu.filter((m) => m.danger)] : []
	);
	// A phone's title-row "More": the wide-only buttons first, then the menu.
	const phoneItems = $derived([...(phoneMenu ?? []), ...menuItems]);
	// The parent a phone's back row names: `back`, else the nearest breadcrumb.
	const up = $derived(back ?? breadcrumb?.at(-1));
	// A phone keeps two badges on the meta line; the rest are a "+n".
	let badges = $state<HTMLSpanElement>();
	let extra = $state(0);
	let noBadges = $state(false);
	$effect(() => {
		const el = badges;
		if (!el) return;
		const count = () => {
			const n = el.querySelectorAll(':scope > :not(.plus)').length;
			noBadges = n === 0;
			extra = Math.max(0, n - 2);
		};
		const mo = new MutationObserver(count);
		mo.observe(el, { childList: true });
		count();
		return () => mo.disconnect();
	});
</script>

<header class="ph" class:compact={signedIn} class:has-tile={!!tile}>
	{#if up}
		<!-- One back affordance on every sub-page (M20): "‹ Parent", never a trail. -->
		<BackLink href={up.href} label={up.label} />
	{/if}
	{#if team}
		<p class="team"><StatusChip state="workspace-{team}" variant="text" /></p>
	{/if}
	<div class="grid" data-tour="page-head" data-vt-detail>
		{#if tile}<span class="tile">
				<IconTile sem={tile} size={signedIn ? 'md' : 'lg'} plain={signedIn} />
			</span>{/if}
		<div class="title" data-tuck use:tuck={title}>
			<h1 class:serif={useSerif}>{title}</h1>
			<TourSlot part="help" />
			{#if phoneItems.length}
				<span class="more-phone"><Menu icon="more" label="Actions" items={phoneItems} /></span>
			{/if}
		</div>
		{#if hasMeta}
			<div
				class="meta"
				class:flow={noBadges || !meta}
				title={signedIn && metaWords ? metaWords : undefined}
			>
				{#if status}<span class="status">{status}</span>{/if}
				{#if meta}
					<span class="badges" class:none={noBadges} bind:this={badges}>
						{@render meta()}{#if extra > 0}<span class="plus" aria-label="{extra} more">
								+{extra}
							</span>{/if}
					</span>
				{/if}
				{#if lede}<span class="lede" class:wide-lede={!phoneLede}>{lede}</span>{/if}
			</div>
		{/if}
		{#if actions || primary || menuItems.length}
			<div
				class="actions"
				class:only-wide={!actions || !!phoneMenu?.length}
				data-tour="page-actions"
			>
				{#if actions}{@render actions()}{/if}
				{#if menuItems.length}
					<span class="wide-only"><Menu label="Actions" items={menuItems} /></span>
				{/if}
				{#if primary}<span class="wide-only"><ActionButton action={primary} /></span>{/if}
			</div>
		{/if}
	</div>
	{#if tabs}<div class="tabs">{@render tabs()}</div>{/if}
	{#if below}<div class="below">{@render below()}</div>{/if}
</header>
<TourSlot part="strip" />
{#if primary}<div class="dock"><ActionBar {primary} desktop="hide" /></div>{/if}

<style>
	.team {
		margin: 0 0 var(--s-1);
		font-weight: var(--w-bold);
	}
	.ph {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-bottom: var(--s-2);
		min-width: 0;
	}

	/* The grid: tile beside the title row and the meta line; actions on the right from 640px,
	   under the meta line on a phone. */
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas:
			'title'
			'meta'
			'actions';
		align-items: center;
		gap: var(--s-1) var(--s-4);
		min-width: 0;
	}
	.has-tile .grid {
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas:
			'tile title'
			'tile meta'
			'actions actions';
		column-gap: var(--s-3);
	}
	.tile {
		grid-area: tile;
		display: flex;
		align-self: center;
	}
	.title {
		grid-area: title;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
	}
	.meta {
		grid-area: meta;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-2);
		min-width: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink3);
	}
	.actions {
		grid-area: actions;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-2);
	}
	/* A grid without a meta line keeps the tile beside the title alone. */
	.has-tile .grid:not(:has(.meta)) {
		grid-template-areas:
			'tile title'
			'actions actions';
	}

	/* The phone's own pieces: the round "More", the "+n" after two badges, the docked primary.
	   From 640px the header carries the same things itself. */
	.dock {
		display: contents;
	}
	.more-phone {
		margin-left: auto;
		flex: none;
	}
	.wide-only,
	.plus {
		display: none;
	}
	.plus {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	@media (min-width: 640px) {
		.more-phone,
		.dock {
			display: none;
		}
		.wide-only {
			display: contents;
		}
	}
	@media (max-width: 639.98px) {
		/* ONE meta line on a phone: the status, or with none the lede, never both. It may take
		   two lines, then ends in an ellipsis. */
		.status ~ .lede {
			display: none;
		}
		.badges + .lede {
			flex-basis: 100%;
		}
		/* The lede starts its own line here, so no dot leads it (as specific as the rule that
		   draws the dot, which comes later). */
		.meta .badges + .lede::before,
		.meta .badges:not(.none) + .lede::before {
			display: none;
		}
		.compact .status,
		.compact .lede {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		.compact .status ~ .lede {
			display: none;
		}
		/* Two badges, then "+n". */
		.badges > :global(:nth-child(n + 3):not(.plus)) {
			display: none;
		}
		.plus {
			display: inline;
		}
		/* The title holds two lines, then an ellipsis. */
		.compact h1 {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		/* The overview's hero comes first on a phone: no lede under the title. */
		.lede.wide-lede,
		.meta:has(> .wide-lede:only-child) {
			display: none;
		}
		/* Only `primary` and `menu`: nothing under the meta line (they are docked or behind More). */
		.actions.only-wide {
			display: none;
		}
	}
	@media (max-width: 479.98px) {
		/* No room for the tile on a small phone: the words take the width. */
		.tile {
			display: none;
		}
		.has-tile .grid {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas:
				'title'
				'meta'
				'actions';
		}
		.has-tile .grid:not(:has(.meta)) {
			grid-template-areas:
				'title'
				'actions';
		}
	}
	@media (min-width: 640px) {
		/* The title keeps room for its own word: at Large text the actions wrap rather than the
		   title breaking mid-word. */
		.grid {
			grid-template-columns: minmax(min(10rem, 100%), 1fr) auto; /* raw-ok: title floor */
			grid-template-areas:
				'title actions'
				'meta actions';
		}
		.has-tile .grid {
			grid-template-columns: auto minmax(min(10rem, 100%), 1fr) auto; /* raw-ok: title floor */
			grid-template-areas:
				'tile title actions'
				'tile meta actions';
		}
		.grid:not(:has(.meta)) {
			grid-template-areas: 'title actions';
		}
		.has-tile .grid:not(:has(.meta)) {
			grid-template-areas: 'tile title actions';
		}
		.actions {
			margin-top: 0;
			flex-wrap: wrap;
			justify-content: flex-end;
		}
		/* ONE meta line on a wide screen: what does not fit ends in an ellipsis (the whole line
		   is in the tooltip). The lede gives way first, then the status; the badges never shrink. */
		.compact .meta {
			flex-wrap: nowrap;
			white-space: nowrap;
		}
		.compact .status {
			flex: 0 1 auto;
			min-width: 0;
			white-space: normal;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		/* The badges keep one line while they fit; when the actions leave too little room (a
		   profile with many job chips beside a narrow column) they wrap onto a second line
		   instead of running under the actions. The lede gives way long before they do. */
		.compact .badges {
			flex: 0 1 auto;
			min-width: 0;
		}
		/* The lede is what tells a leader what the page is for: it may take two lines before it
		   ends in an ellipsis (one line cut it mid-sentence beside a primary button). */
		.compact .meta {
			align-items: flex-start;
		}
		.compact .lede {
			flex-shrink: 999;
			min-width: 0;
			white-space: normal;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		/* ONE meta line on a wide screen, read as one sentence: the status, a dot, then the lede,
		   flowing on and clamped to two lines as a whole (the whole line is in the tooltip). The
		   lede gives way first because it comes last; a header with badges keeps the row above. Two clamped
		   columns side by side read as a ragged table (2026-12-05, consistency pass). */
		.compact .meta.flow {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		.compact .flow .status,
		.compact .flow .lede {
			display: inline;
		}
		.compact .flow .status + .lede::before,
		.compact .flow .status + .badges.none + .lede::before {
			margin-left: var(--s-2);
		}
	}

	h1 {
		min-width: 0;
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	h1.serif {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
	}
	.compact h1 {
		font-size: var(--t-xl);
		line-height: var(--lh-head);
	}
	.status {
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.badges.none {
		display: none;
	}
	.badges {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	/* A dot between the state and the lede, drawn, so screen readers do not read it. */
	.status + .lede::before,
	.status + .badges.none + .lede::before,
	.badges:not(.none) + .lede::before {
		content: '';
		display: inline-block;
		width: 3px;
		height: 3px;
		margin: 0 var(--s-2) 0 0;
		border-radius: 50%;
		background: currentColor;
		vertical-align: middle;
		opacity: 0.7;
	}
	/* Public pages: the lede is a paragraph of its own, as before. */
	.ph:not(.compact) .meta {
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 62ch;
	}
	.ph:not(.compact) .status + .lede::before {
		display: none;
	}
	.ph > :global(.back + .grid) {
		margin-top: calc(-1 * var(--s-2));
	}
	.tabs {
		min-width: 0;
		padding-top: var(--s-1);
	}
	/* A strip that drew nothing, and the docked bar (fixed by the thumb), take no row of the page. */
	.tabs:not(:has(*)) {
		display: none;
	}
	.below {
		min-width: 0;
		padding-top: var(--s-3);
	}
	/* In line with the title, past the tile (IconTile md 2.25rem, lg 3rem), wherever the tile shows. */
	@media (min-width: 480px) {
		.has-tile .below {
			padding-left: calc(var(--s-12) + var(--s-3));
		}
		.has-tile.compact .below {
			padding-left: calc(2.25rem + var(--s-3)); /* raw-ok: lines up with the 2.25rem icon */
		}
	}
</style>
