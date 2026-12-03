<script lang="ts">
	// Team news on My Sundays: the newest three items meant for you (pinned first), each a
	// wide row to its place on /my/news, with "New" on what came in since you last looked.
	import { Badge } from '#lib/components/ui/index.js';
	import BoardCard from './BoardCard.svelte';

	let {
		items,
		total,
		unread
	}: {
		items: { slug: string; title: string; pinned: boolean; unread: boolean; publishedAt: string }[];
		total: number;
		unread: number;
	} = $props();

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
</script>

<BoardCard sem="news" id="news" title="Team news" figure={unread ? `${unread} new` : undefined}>
	<ul class="rows">
		{#each items as n (n.slug)}
			<li>
				<a href="/my/news#{n.slug}" class="row">
					<time datetime={n.publishedAt}>{day(n.publishedAt)}</time>
					<span class="t">{n.title}</span>
					<span class="tags">
						{#if n.unread}<Badge tone="info">New</Badge>{/if}
						{#if n.pinned}<Badge tone="warn">Pinned</Badge>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
	<p class="all">
		<a href="/my/news">{total > items.length ? `All ${total} news items` : 'Open team news'}</a>
	</p>
</BoardCard>

<style>
	.all {
		margin: 0;
		padding: var(--s-3) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows li + li {
		border-top: 1px solid var(--ln);
	}
	.row {
		display: grid;
		grid-template-columns: 4.5rem 1fr auto;
		gap: var(--s-4);
		align-items: center;
		min-height: var(--row-list);
		padding: var(--s-3) var(--s-5);
		color: var(--ink);
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:active {
		transform: scale(0.99);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	time {
		color: var(--ink2);
	}
	.t {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.tags {
		display: flex;
		gap: var(--s-2);
	}
	@media (max-width: 479.98px) {
		.row {
			grid-template-columns: 1fr auto;
		}
		time {
			grid-column: 1 / -1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
		.row:active {
			transform: none;
		}
	}
</style>
