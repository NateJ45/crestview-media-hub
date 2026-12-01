<script lang="ts">
	// The Team news list shared by /my/news and /worship/news: one card each, with the title, the
	// day it went out, "New" and "Pinned" in words, then the update itself.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { Badge, Card, EmptyState } from '#lib/components/ui/index.js';
	import { canEditNewsFor } from '#lib/worship-access.js';
	import { BlockBody, type ParsedDoc } from '#lib/editor/index.js';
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
			<Card as="article" sem="news" title={n.title} figure={day(n.publishedAt)}>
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
						{#if n.audience !== 'all'}<Badge>{audienceWords(n.audience)}</Badge>{/if}
					</p>
					<BlockBody doc={n.doc} interactive={false} />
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
