<script lang="ts">
	// Team news: short updates from the coordinators, pinned first then newest. One card each:
	// the title, the day it went out, "New" and "Pinned" in words, then the update itself.
	import { Badge, Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import { BlockBody } from '#lib/editor/index.js';
	import { audienceWords } from '#lib/announcements.js';
	import { reveal } from '#lib/motion.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
</script>

<svelte:head><title>Team news · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col mid">
	<PageHeader
		title="Team news"
		lede="Short updates from the coordinators. The newest is at the top, after anything pinned."
	>
		{#snippet actions()}
			{#if data.canEdit}
				<Button href="/admin/news" variant="secondary" icon="edit">Write team news</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<div class="measure-wide stack">
		{#each data.items as n, i (n.slug)}
			<div id={n.slug} class="item" use:reveal={{ index: i }}>
				<Card as="article" title={n.title} figure={day(n.publishedAt)}>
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
			<EmptyState title="No team news yet" icon="mail">
				<p>When a coordinator posts an update, you will find it here and on My Sundays.</p>
			</EmptyState>
		{/each}
	</div>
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
