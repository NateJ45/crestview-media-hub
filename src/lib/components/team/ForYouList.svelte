<script lang="ts">
	// The For you list: one row per item, newest first, with an icon for its kind, "New" in
	// words (never colour alone) and one link. Coordinator kinds carry a "Coordinators" chip.
	import Icon from '../Icon.svelte';
	import { Badge } from '../ui/index.js';
	import type { ForYouItem, ForYouKind } from '#lib/server/for-you.js';
	import { listFlip } from '#lib/motion.js';

	let { items }: { items: ForYouItem[] } = $props();

	const ICON = {
		ask: 'team',
		offer: 'check',
		news: 'mail',
		sunday: 'calendar',
		enquiry: 'user',
		'open-offer': 'plus',
		'open-ask': 'clock',
		shoot: 'camera',
		level: 'bolt',
		badge: 'medal'
	} as const satisfies Record<ForYouKind, string>;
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
		<li class:unread={item.unread} animate:listFlip>
			<a href={item.href} class="row">
				<span class="ic k-{item.kind}" aria-hidden="true">
					<Icon name={ICON[item.kind]} size={20} />
				</span>
				<span class="body">
					<span class="title">{item.title}</span>
					<span class="detail">{item.detail}</span>
					<span class="meta">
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
	.ic {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink2);
	}
	.unread .ic {
		background: var(--accbg);
		color: var(--acc);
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
