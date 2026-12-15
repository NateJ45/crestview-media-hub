<script lang="ts">
	// A heading for a block of cards or a card's own head: title, optional count, optional lede,
	// and a link or action on the right. The calmer hub (DESIGN.md "Cards and section labels"):
	// a small grey caps label with a plain grey count, never a pill; `display` (public pages)
	// keeps its big heading.
	import type { Snippet } from 'svelte';

	let {
		title,
		level = 2,
		count,
		lede,
		link,
		action,
		id,
		display = false,
		fill = false
	}: {
		title: string;
		level?: 2 | 3;
		count?: number | string;
		lede?: string;
		link?: { href: string; label: string };
		action?: Snippet;
		id?: string;
		/** Public pages: a big sans section heading (the public display-2 style). */
		display?: boolean;
		/** The lede runs the width of its card instead of the reading measure. */
		fill?: boolean;
	} = $props();
</script>

<div class="sh" class:display>
	<div class="text">
		<svelte:element this={`h${level}`} class="title" class:small={level === 3} {id}>
			{title}
			{#if count !== undefined}<span class="count">{count}</span>{/if}
		</svelte:element>
		{#if lede}<p class="lede" class:fill>{lede}</p>{/if}
	</div>
	{#if link}
		<a class="link" href={link.href}>{link.label}</a>
	{:else if action}
		<div class="action">{@render action()}</div>
	{/if}
</div>

<style>
	.sh {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-3);
		flex-wrap: wrap;
	}
	.text:has(.fill) {
		flex: 1 1 100%;
	}
	.lede.fill {
		max-width: none;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.title {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		line-height: var(--lh-head);
		color: var(--ink3);
	}
	/* Public headings: heading to lede is one step (--pub-stack-1) wherever it is used. */
	.display .text {
		gap: var(--pub-stack-1);
	}
	.display .title {
		display: block;
		text-transform: none;
		color: var(--ink);
		font-family: var(--sans);
		font-size: var(--pub-display-2);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		overflow-wrap: break-word;
		text-wrap: balance;
	}
	.display .lede {
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		font-size: var(--t-lg);
		line-height: var(--lh-body);
		max-width: 40rem;
	}
	.display .link {
		font-size: var(--t-base);
	}
	.title.small {
		font-size: var(--t-xs);
	}
	.count {
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		letter-spacing: 0;
		text-transform: none;
		color: var(--ink3);
	}
	/* The big public heading keeps its own look and a quiet count too. */
	.display .count {
		font-size: var(--t-base);
	}
	.lede {
		color: var(--ink2);
		max-width: 62ch;
	}
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-weight: var(--w-medium);
		font-size: var(--t-sm);
	}
</style>
