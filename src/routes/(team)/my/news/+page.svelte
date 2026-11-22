<script lang="ts">
	// Team news: short updates from the coordinators, pinned first then newest. Each item is a
	// wide row: the day it went out on the left, the title and words on the right. "New" marks
	// what came in since you last looked.
	import { Badge, Button, EmptyState, PageHeader } from '#lib/components/ui/index.js';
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

<div class="page-wrap">
	<PageHeader
		title="Team news"
		lede="Short updates from the coordinators. The newest is at the top, after anything pinned."
	/>

	{#if data.canEdit}
		<p class="edit">
			<Button href="/admin/news" variant="secondary" icon="edit">Write team news</Button>
		</p>
	{/if}

	{#if data.items.length}
		<ol class="feed">
			{#each data.items as n, i (n.slug)}
				<li id={n.slug} use:reveal={{ index: i }}>
					<article class="item" class:pinned={n.pinned} aria-labelledby="t-{n.slug}">
						<div class="when">
							<time datetime={n.publishedAt}>{day(n.publishedAt)}</time>
							<span class="by">{n.by}</span>
						</div>
						<div class="main">
							<div class="tags">
								{#if n.unread}<Badge tone="info">New</Badge>{/if}
								{#if n.pinned}<Badge tone="warn">Pinned</Badge>{/if}
								{#if n.audience !== 'all'}<Badge>{audienceWords(n.audience)}</Badge>{/if}
							</div>
							<h2 id="t-{n.slug}">{n.title}</h2>
							<div class="body"><BlockBody doc={n.doc} interactive={false} /></div>
						</div>
					</article>
				</li>
			{/each}
		</ol>
	{:else}
		<EmptyState title="No team news yet" icon="mail">
			<p>When a coordinator posts an update, you will find it here and on My Sundays.</p>
		</EmptyState>
	{/if}
</div>

<style>
	.edit {
		margin: 0 0 var(--s-5);
	}
	.feed {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.feed li {
		scroll-margin-top: calc(var(--top-h, 64px) + var(--s-4));
	}
	.item {
		display: grid;
		grid-template-columns: 9rem 1fr;
		gap: var(--s-5);
		padding: var(--s-5) var(--s-6);
		background: var(--card);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
	}
	.item.pinned {
		border-color: var(--warn);
		box-shadow:
			inset 4px 0 0 var(--warn),
			var(--e-1);
	}
	li:target .item {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.when {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		color: var(--ink2);
	}
	.when time {
		font-weight: 600;
		color: var(--ink);
	}
	.main {
		min-width: 0;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tags:empty {
		display: none;
	}
	h2 {
		margin: var(--s-2) 0 var(--s-3);
		font-size: var(--t-xl);
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	.body {
		max-width: 70ch;
	}
	@media (max-width: 640px) {
		.item {
			grid-template-columns: 1fr;
			gap: var(--s-3);
			padding: var(--s-4);
		}
		.when {
			flex-direction: row;
			gap: var(--s-2);
		}
		.when .by::before {
			content: '·';
			margin-right: var(--s-2);
		}
	}
</style>
