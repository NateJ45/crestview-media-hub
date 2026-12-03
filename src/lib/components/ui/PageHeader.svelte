<script lang="ts">
	// The top of every page, drawn on a fixed grid so nothing wraps raggedly:
	//
	//   crumbs or back link                                  (optional)
	//   [tile]  Title (?)                         [actions]  the title row
	//           one meta line: status, badges, lede          ONE line, never two
	//   tabs                                                  (optional)
	//   "New here?" tour strip                                its own row, under the header
	//
	// The help "?" always sits right after the title. `status` (state: "12 people on the rota")
	// leads the meta line; a `lede` (what the page is for) follows it on the same line, muted,
	// and ends in an ellipsis on a wide screen rather than wrapping. On a phone the actions drop
	// under the meta line. One h1 per page. Signed-in pages (/my, /admin, /wiki, /welcome, /worship) set
	// the title in Figtree; public pages keep Newsreader (override with `serif`).
	// The title row tucks into the top rail as the page scrolls (`tuck`, DESIGN.md "Title tucks
	// into the rail"); `data-vt-detail` is where a tapped card lands ("Card opens into its page").
	// docs/DESIGN.md "Page header".
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import TourSlot from '../tours/TourSlot.svelte';
	import { semKeyForPath } from '#lib/semantics.js';
	import { tuck } from '#lib/page-title.svelte.js';

	let {
		title,
		lede,
		back,
		breadcrumb,
		status,
		meta,
		actions,
		tabs,
		below,
		serif,
		sem
	}: {
		title: string;
		/** What the page is for, in one short sentence. Shares the meta line with `status`. */
		lede?: string;
		back?: { href: string; label: string };
		/** Parent pages, nearest last: [{ href: '/admin', label: 'Admin' }]. */
		breadcrumb?: { href: string; label: string }[];
		/** One short line of state under the title ("12 volunteers, 2 away"). */
		status?: string;
		/** Badges or the date beside the status, on the meta line. */
		meta?: Snippet;
		actions?: Snippet;
		tabs?: Snippet;
		/** A quiet line that belongs to the header, under it and above the tour strip (the daily verse). */
		below?: Snippet;
		/** Newsreader title. Default: on for public pages, off in the signed-in areas. */
		serif?: boolean;
		/** A key in #lib/semantics.ts for the tile beside the title. Default: this page's own,
		 *  in the signed-in areas. */
		sem?: string;
	} = $props();

	const signedIn = $derived(/^\/(my|admin|wiki|welcome|worship)(\/|$)/.test(page.url.pathname));
	const useSerif = $derived(serif ?? !signedIn);
	// The Academy and This Sunday draw their own headers.
	const tile = $derived(
		sem ??
			(signedIn && !/^\/my\/(learn|this-sunday)/.test(page.url.pathname)
				? semKeyForPath(page.url.pathname)
				: null)
	);
	const hasMeta = $derived(!!(status || meta || lede));
	// The whole meta line, for the tooltip when the wide screen cuts it short.
	const metaWords = $derived([status, lede].filter(Boolean).join('. '));
</script>

<header class="ph" class:compact={signedIn} class:has-tile={!!tile}>
	{#if breadcrumb?.length}
		<nav class="crumbs" aria-label="Breadcrumb">
			<ol>
				{#each breadcrumb as c (c.href)}
					<li>
						<a href={c.href}>{c.label}</a>
						<span class="sep" aria-hidden="true"><Icon name="chevron" size={16} /></span>
					</li>
				{/each}
			</ol>
		</nav>
	{:else if back}
		<a class="back" href={back.href}>
			<span class="flip"><Icon name="arrow-right" size={20} /></span>{back.label}
		</a>
	{/if}
	<div class="grid" data-tour="page-head" data-vt-detail>
		{#if tile}<span class="tile"><IconTile sem={tile} size={signedIn ? 'md' : 'lg'} /></span>{/if}
		<div class="title" data-tuck use:tuck={title}>
			<h1 class:serif={useSerif}>{title}</h1>
			<TourSlot part="help" />
		</div>
		{#if hasMeta}
			<div class="meta" title={signedIn && metaWords ? metaWords : undefined}>
				{#if status}<span class="status">{status}</span>{/if}
				{#if meta}<span class="badges">{@render meta()}</span>{/if}
				{#if lede}<span class="lede">{lede}</span>{/if}
			</div>
		{/if}
		{#if actions}<div class="actions" data-tour="page-actions">{@render actions()}</div>{/if}
	</div>
	{#if tabs}<div class="tabs">{@render tabs()}</div>{/if}
	{#if below}<div class="below">{@render below()}</div>{/if}
</header>
<TourSlot part="strip" />

<style>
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

	@media (max-width: 639.98px) {
		/* On a phone the line may wrap: the lede starts its own line, so no dot leads it. */
		.status + .lede,
		.badges + .lede {
			flex-basis: 100%;
		}
		.meta .status + .lede::before,
		.meta .badges + .lede::before {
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
		.grid {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-areas:
				'title actions'
				'meta actions';
		}
		.has-tile .grid {
			grid-template-columns: auto minmax(0, 1fr) auto;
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
			flex-wrap: nowrap;
			justify-content: flex-end;
		}
		/* ONE meta line on a wide screen: what does not fit ends in an ellipsis (the whole line
		   is in the tooltip). The status and badges never shrink; the lede gives way. */
		.compact .meta {
			flex-wrap: nowrap;
			white-space: nowrap;
		}
		.compact .status {
			flex: none;
		}
		/* The badges keep one line while they fit; when the actions leave too little room (a
		   profile with many job chips beside a narrow column) they wrap onto a second line
		   instead of running under the actions. The lede gives way long before they do. */
		.compact .badges {
			flex: 0 1 auto;
			min-width: 0;
		}
		.compact .lede {
			flex-shrink: 999;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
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
	.badges {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	/* A dot between the state and the lede, drawn, so screen readers do not read it. */
	.status + .lede::before,
	.badges + .lede::before {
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

	.back,
	.crumbs a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		color: var(--ink2);
	}
	.back {
		align-self: flex-start;
	}
	.back:hover,
	.crumbs a:hover {
		color: var(--acc);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.crumbs ol {
		display: flex;
		flex-wrap: wrap;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.crumbs li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.sep {
		display: inline-flex;
		color: var(--ink3);
	}
	.crumbs + .grid,
	.back + .grid {
		margin-top: calc(-1 * var(--s-2));
	}
	.tabs {
		min-width: 0;
		padding-top: var(--s-1);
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
