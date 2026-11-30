<script lang="ts">
	// The top of every page: an optional breadcrumb (or back link), the title, a lede, ONE
	// status line, and the page's actions on the right from 1024px (one primary at most; the
	// rest go in a `Menu`). `tabs` holds view tabs or a Segmented control under the header.
	// One h1 per page. Signed-in pages (/my, /admin, /wiki, /welcome) set the title in Figtree
	// 700; public pages keep Newsreader. Override with `serif`.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import TourSlot from '../tours/TourSlot.svelte';
	import { semKeyForPath } from '#lib/semantics.js';

	let {
		title,
		lede,
		back,
		breadcrumb,
		status,
		meta,
		actions,
		tabs,
		serif,
		sem
	}: {
		title: string;
		lede?: string;
		back?: { href: string; label: string };
		/** Parent pages, nearest last: [{ href: '/admin', label: 'Admin' }]. */
		breadcrumb?: { href: string; label: string }[];
		/** One short line of state under the title ("12 volunteers, 2 away"). */
		status?: string;
		/** Badges or the date beside the status (older pages). */
		meta?: Snippet;
		actions?: Snippet;
		tabs?: Snippet;
		/** Newsreader title. Default: on for public pages, off in the signed-in areas. */
		serif?: boolean;
		/** A key in #lib/semantics.ts for the tile beside the title. Default: this page's own,
		 *  in the signed-in areas. */
		sem?: string;
	} = $props();

	const signedIn = $derived(/^\/(my|admin|wiki|welcome)(\/|$)/.test(page.url.pathname));
	const useSerif = $derived(serif ?? !signedIn);
	// The Academy and This Sunday draw their own headers.
	const tile = $derived(
		sem ??
			(signedIn && !/^\/my\/(learn|this-sunday)/.test(page.url.pathname)
				? semKeyForPath(page.url.pathname)
				: null)
	);
</script>

<header class="ph" class:compact={signedIn}>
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
	<div class="row" data-tour="page-head">
		<div class="lead">
			{#if tile}<span class="tile"><IconTile sem={tile} size={signedIn ? 'md' : 'lg'} /></span>{/if}
			<div class="text">
				<div class="line">
					<h1 class:serif={useSerif}>{title}</h1>
					<TourSlot />
					{#if status || meta}
						<div class="meta">
							{#if status}<p class="status">{status}</p>{/if}
							{#if meta}{@render meta()}{/if}
						</div>
					{/if}
				</div>
				{#if lede}<p class="lede" title={lede}>{lede}</p>{/if}
			</div>
		</div>
		{#if actions}<div class="actions" data-tour="page-actions">{@render actions()}</div>{/if}
	</div>
	{#if tabs}<div class="tabs">{@render tabs()}</div>{/if}
</header>

<style>
	/* The tile and the words travel together: the actions alone go to the far side. */
	.lead {
		display: flex;
		gap: var(--s-4);
		min-width: 0;
	}
	.tile {
		flex: none;
		align-self: flex-start;
	}
	@media (max-width: 479.98px) {
		.tile {
			display: none;
		}
	}
	.ph {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-bottom: var(--s-2);
	}
	.back,
	.crumbs a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: 600;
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
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	h1 {
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--t-2xl);
		line-height: 1.15;
		letter-spacing: -0.015em;
		color: var(--ink);
	}
	h1.serif {
		font-family: var(--serif);
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	.lede {
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
		max-width: 62ch;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.status {
		font-size: var(--t-sm);
		font-weight: 500;
		color: var(--ink3);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.tabs {
		min-width: 0;
		padding-top: var(--s-1);
	}
	@media (min-width: 1024px) {
		.row {
			flex-direction: row;
			align-items: flex-end;
			justify-content: space-between;
		}
		.actions {
			flex-shrink: 0;
		}
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-3);
		min-width: 0;
	}

	/* App pages (signed in): ONE line, icon tile, title, a short status, actions at the right.
	   The lede is a single muted line under it from 900px (it ends in an ellipsis rather than
	   wrapping), and may wrap on a phone. docs/DESIGN.md "Page header". */
	.compact .lead {
		align-items: center;
		gap: var(--s-3);
	}
	.compact .tile {
		align-self: center;
	}
	.compact h1 {
		font-size: var(--t-xl);
		line-height: 1.2;
	}
	.compact .text {
		gap: 2px;
	}
	.compact .lede {
		font-size: var(--t-sm);
		line-height: 1.4;
		color: var(--ink3);
		max-width: none;
	}
	.compact .row {
		gap: var(--s-2) var(--s-4);
	}
	@media (min-width: 900px) {
		.compact .lede {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
	@media (min-width: 640px) {
		.compact .row {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
		}
		.compact .actions {
			flex-shrink: 0;
		}
	}
</style>
