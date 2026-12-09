<script lang="ts">
	// The Team news feed shared by /my/news and /worship-team/news (DESIGN.md "Team news"): one flat
	// panel at a reading width, an update after another with a hairline between. Each update
	// leads with one line of facts (the day, who it is from, who it is for), then "Pinned" and
	// "New" in words, the title in full (it wraps, never cut) and the update itself (clamped,
	// with Read more: ui/Clamp). `index`: from 1024px a rail beside the feed lists every update
	// by day and title, so a long list can be jumped through; a phone has the feed alone.
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { Badge, EmptyState } from '#lib/components/ui/index.js';
	import { canEditNewsFor } from '#lib/worship-access.js';
	import { BlockBody, type ParsedDoc } from '#lib/editor/index.js';
	import Clamp from '#lib/components/ui/Clamp.svelte';
	import { audienceWords, type Audience } from '#lib/announcements.js';
	import { reveal } from '#lib/motion.js';
	import { contextMenu, linkMenu } from '#lib/components/ui/context-menu.svelte.js';

	let {
		items,
		emptyTitle,
		emptyText,
		index = false,
		level = 2
	}: {
		items: {
			slug: string;
			title: string;
			doc: ParsedDoc;
			audience: Audience;
			pinned: boolean;
			publishedAt: string;
			by: string;
			unread: boolean;
		}[];
		emptyTitle: string;
		emptyText: string;
		/** Beside the feed from 1024px: every update by day and title, as jump links. */
		index?: boolean;
		/** The heading level of an update's title (3 under a section heading). */
		level?: 2 | 3;
	} = $props();

	const fmt = (iso: string, weekday: boolean) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: weekday ? 'short' : undefined,
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
	// A rail for two updates would only repeat the page.
	const railed = $derived(index && items.length > 2);
</script>

{#if items.length}
	<div class:col-rail={railed} class="wrap">
		<div class="feed">
			{#each items as n, i (n.slug)}
				<article id={n.slug} class="post" use:reveal={{ index: i }}>
					<!-- The update's heading has its menu (the words below keep the browser's): its own
					     link, and Edit for someone who may edit it. -->
					<header
						use:contextMenu={() =>
							linkMenu(n.title, `${page.url.pathname}#${n.slug}`, [
								canEditNewsFor(page.data.myRoles, n.audience) && {
									label: 'Edit',
									icon: 'edit' as const,
									href: `/admin/news/${n.slug}`
								}
							])}
					>
						<p class="meta">
							<time datetime={n.publishedAt}>{fmt(n.publishedAt, true)}</time>
							<span class="dot" aria-hidden="true">·</span>
							<span>From {n.by}</span>
							<span class="dot" aria-hidden="true">·</span>
							<span>{audienceWords(n.audience)}</span>
							{#if canEditNewsFor(page.data.myRoles, n.audience)}
								<span class="edit"><EditThis href="/admin/news/{n.slug}" /></span>
							{/if}
						</p>
						<svelte:element this={`h${level}`} class="title">
							{n.title}
							{#if n.pinned}
								<span class="flag"><Icon name="pushpin" size={14} stroke={2.2} />Pinned</span>
							{/if}
							{#if n.unread}<Badge tone="info">New</Badge>{/if}
						</svelte:element>
					</header>
					<Clamp lines={6} wideLines={12}>
						<BlockBody doc={n.doc} interactive={false} />
					</Clamp>
				</article>
			{/each}
		</div>
		{#if railed}
			<nav class="rail sticky index" aria-label="Updates on this page">
				<p class="index-h">On this page</p>
				<ul>
					{#each items as n (n.slug)}
						<li>
							<a href="#{n.slug}">
								<time datetime={n.publishedAt}>{fmt(n.publishedAt, false)}</time>
								<span class="t">{n.title}</span>
								{#if n.unread}<span class="new">New</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
	</div>
{:else if emptyTitle}
	<EmptyState title={emptyTitle} icon="mail">
		<p>{emptyText}</p>
	</EmptyState>
{/if}

<style>
	.wrap:not(.col-rail) {
		max-width: var(--measure-wide);
	}
	.feed {
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	.post {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-5) var(--card-pad);
		scroll-margin-top: calc(var(--top-h, 64px) + var(--s-4));
	}
	.post + .post {
		border-top: 1px solid var(--ln);
	}
	.post:target {
		box-shadow: var(--ring-acc);
		border-radius: var(--r-lg);
	}
	header {
		display: grid;
		gap: var(--s-1h);
	}
	/* One line of facts: the day, who it is from, who it is for. It wraps, never clips. */
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-2);
		min-height: var(--s-6);
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.meta time {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.edit {
		margin-inline-start: auto;
	}
	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1h) var(--s-2);
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.flag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.index {
		display: none;
	}
	@media (min-width: 1024px) {
		.index {
			display: flex;
			gap: var(--s-2);
		}
	}
	.index-h {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.index ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-inline-start: 1px solid var(--ln);
	}
	.index a {
		display: grid;
		grid-template-columns: 3.5rem minmax(0, 1fr) auto;
		align-items: baseline;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		text-decoration: none;
	}
	.index a:hover {
		color: var(--ink);
		background: var(--sf2);
	}
	.index time {
		color: var(--ink3);
	}
	.index .t {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.new {
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
</style>
