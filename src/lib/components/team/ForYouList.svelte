<script lang="ts">
	// The For you list: one row per item, newest first, with an icon for its kind, "New" in
	// words (never colour alone) and one link. Coordinator kinds carry a "Coordinators" chip.
	import Icon from '../Icon.svelte';
	import { Badge, IconTile } from '../ui/index.js';
	import { sem } from '#lib/semantics.js';
	import type { ForYouItem, ForYouKind } from '#lib/server/for-you.js';
	import { appear, leave, listFlip } from '#lib/motion.js';

	let { items }: { items: ForYouItem[] } = $props();

	const COORD = new Set<ForYouKind>(['enquiry', 'open-offer', 'open-ask']);

	const when = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
</script>

<ul class="fy">
	{#each items as item (item.key)}
		<li class:unread={item.unread} animate:listFlip in:appear out:leave>
			<a href={item.href} class="row">
				<IconTile sem="fy-{item.kind}" />
				<span class="body">
					<span class="title">{item.title}</span>
					<span class="detail">{item.detail}</span>
					<span class="meta">
						<span class="kind">{sem(`fy-${item.kind}`).label}</span>
						<span>{when(item.at)}</span>
						{#if item.unread}<Badge tone="info">New</Badge>{/if}
						{#if COORD.has(item.kind)}<Badge>Coordinators</Badge>{/if}
					</span>
				</span>
				<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.fy {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.fy li + li {
		border-top: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: 48px;
		padding: var(--s-3) var(--s-4);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.unread {
		background: color-mix(in srgb, var(--accbg) 55%, transparent);
	}
	.kind {
		font-weight: 700;
		color: var(--ink2);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.unread .title {
		font-weight: 700;
	}
	.detail {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: 2px;
		color: var(--ink3);
		font-size: var(--t-xs);
	}
	.go {
		flex: none;
		align-self: center;
		color: var(--ink3);
	}
</style>
