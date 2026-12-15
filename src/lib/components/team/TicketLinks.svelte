<script lang="ts">
	// The foot of the next-Sunday ticket: the ways into the day (checklist, team, order, swap) as
	// quiet links on the card itself (no tile of their own since the 2026-12-03 layout pass: the
	// ticket is the one surface), each an accent icon and words, 48px tall. Always there, also in the evening after today's services end, when
	// they point at the next Sunday.
	import type { ComponentProps } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { roomHref } from '#lib/chat-ui.js';

	let {
		date,
		checklist = null,
		swap = '',
		crew = '',
		brief = false
	}: {
		/** The ticket's own day: the team and order links open that day, not this week's. */
		date: string;
		/** The checklist for this Sunday; `steps` 0 (nothing to tick yet) leaves the count off. */
		checklist?: { href: string; done: number; steps: number } | null;
		/** Where "Offer a swap" for this Sunday goes, '' for none. */
		swap?: string;
		/** This Sunday's crew room id (team chat on and the room open), '' for none. */
		crew?: string;
		/** A Photo or Video Sunday: one way into the Sunday brief, no booth team or order links. */
		brief?: boolean;
	} = $props();

	type Way = {
		href: string;
		icon: ComponentProps<typeof Icon>['name'];
		words: string;
		sub?: string;
	};
	const ways = $derived(
		[
			checklist && {
				href: checklist.href,
				icon: 'list',
				words: 'Checklist',
				sub: checklist.steps > 0 ? `${checklist.done} of ${checklist.steps} done` : undefined
			},
			{
				href: `/my/schedule/${date.slice(0, 10)}${brief ? '?tab=files' : ''}`,
				icon: 'team',
				words: brief ? 'Sunday brief' : "Who's on"
			},
			!brief && {
				href: `/my/schedule/${date.slice(0, 10)}?tab=order`,
				icon: 'slides',
				words: 'Order of service'
			},
			swap && { href: swap, icon: 'route', words: 'Offer a swap' },
			crew && { href: roomHref(crew), icon: 'chat', words: 'Crew chat' }
		].filter(Boolean) as Way[]
	);
</script>

<nav class="ways" aria-label="For this Sunday">
	<ul>
		{#each ways as w (w.href)}
			<li>
				<a class="way" href={w.href}>
					<span class="ic"><Icon name={w.icon} size={18} /></span>
					<span class="words">
						<span class="w">{w.words}</span>
						{#if w.sub}<span class="s">{w.sub}</span>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	/* Two by two on a phone, one row of four from 600px of card (they wrap rather than squeeze). */
	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0 var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Icon and words side by side while the words have about 5rem; in a narrower tile (320px with
	   Large text) the words drop under the icon instead of breaking inside a word. */
	.way {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		align-content: flex-start;
		gap: var(--s-3);
		block-size: 100%;
		min-height: 48px;
		padding-block: var(--s-1);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition: transform var(--dur-1) var(--press);
	}
	.way:active {
		transform: scale(0.98);
	}
	@media (hover: hover) {
		.way:hover .w {
			text-decoration: underline;
		}
	}
	.way:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.ic {
		display: grid;
		place-items: center;
		flex: none;
		inline-size: 24px;
		block-size: 24px;
		color: var(--acc);
	}
	.words {
		display: grid;
		flex: 1 1 5rem;
		min-width: 0;
		line-height: var(--lh-head);
	}
	.w {
		overflow-wrap: break-word;
	}
	.s {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		font-variant-numeric: tabular-nums;
	}
	/* `ticket` is the NextShift card's own width. */
	@container ticket (min-width: 600px) {
		ul {
			grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		}
		/* Four across: the icon over the words, so "Order of service" keeps one line. */
		.way {
			flex-direction: column;
			align-items: flex-start;
			gap: var(--s-1);
			padding-block: var(--s-2);
		}
		.words {
			flex: none;
		}
	}
</style>
