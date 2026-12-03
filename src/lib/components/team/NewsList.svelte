<script lang="ts">
	// The Team news list shared by /my/news and /worship/news: one card each, with the title,
	// "New" and "Pinned" in words, the update itself (clamped, with Read more: ui/Clamp) and a
	// footer line, the day it went out at the left and who it is for at the right.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { Badge, Card, EmptyState } from '#lib/components/ui/index.js';
	import { canEditNewsFor } from '#lib/worship-access.js';
	import { BlockBody, type ParsedDoc } from '#lib/editor/index.js';
	import Clamp from '#lib/components/ui/Clamp.svelte';
	import { audienceWords, type Audience } from '#lib/announcements.js';
	import { reveal } from '#lib/motion.js';

	let {
		items,
		emptyTitle,
		emptyText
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
	} = $props();

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
</script>

<div class="board">
	{#each items as n, i (n.slug)}
		<div id={n.slug} class="item" use:reveal={{ index: i }}>
			<Card as="article" sem="news" title={n.title}>
				{#snippet action()}
					{#if canEditNewsFor(page.data.myRoles, n.audience)}
						<EditThis href="/admin/news/{n.slug}" />
					{/if}
				{/snippet}
				<div class="stack">
					<p class="tags">
						<span class="by">From {n.by}</span>
						{#if n.unread}<Badge tone="info">New</Badge>{/if}
						{#if n.pinned}<Badge tone="warn">Pinned</Badge>{/if}
					</p>
					<Clamp lines={4} wideLines={12}>
						<BlockBody doc={n.doc} interactive={false} />
					</Clamp>
					<p class="foot">
						<time datetime={n.publishedAt}>{day(n.publishedAt)}</time>
						<span class="for">{audienceWords(n.audience)}</span>
					</p>
				</div>
			</Card>
		</div>
	{:else}
		<EmptyState title={emptyTitle} icon="mail">
			<p>{emptyText}</p>
		</EmptyState>
	{/each}
</div>

<style>
	.item {
		scroll-margin-top: calc(var(--top-h, 64px) + var(--s-4));
	}
	.item:target :global(article) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* One footer line: the date at the left, the audience at the right; it wraps, never clips. */
	.foot {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.for {
		text-align: end;
		margin-inline-start: auto;
	}
	.tags {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
