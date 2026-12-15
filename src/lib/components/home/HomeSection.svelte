<script lang="ts">
	// A section of the calm home: a small grey label, one count, and one link or button on the right.
	// The body is rows or cards, never a card around a card (docs/CALMER-HUB-TAKE.md, the quiet pass).
	import type { Snippet } from 'svelte';

	let {
		title,
		count,
		link,
		action,
		hideLinkFrom,
		children
	}: {
		title: string;
		count?: number | string;
		link?: { href: string; label: string };
		action?: Snippet;
		/** Hide the link from this width up (the calendar's own "Mark a day away" takes over). */
		hideLinkFrom?: 'lg';
		children: Snippet;
	} = $props();

	const uid = $props.id();
</script>

<section class="hs" aria-labelledby="hs-{uid}">
	<header class="hd">
		<h2 id="hs-{uid}" class="label">
			{title}{#if count !== undefined}<span class="n">{count}</span>{/if}
		</h2>
		{#if action}
			{@render action()}
		{:else if link}
			<a class="lnk" class:lg-hide={hideLinkFrom === 'lg'} href={link.href}>{link.label}</a>
		{/if}
	</header>
	{@render children()}
</section>

<style>
	.hs {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.hd {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
		padding-inline: var(--s-1);
	}
	.label {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.n {
		margin-inline-start: var(--s-2);
		font-weight: var(--w-regular);
	}
	.lnk {
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--acc);
		text-decoration: none;
		/* a 44px target without a 44px line */
		padding-block: var(--s-2);
		margin-block: calc(var(--s-2) * -1);
	}
	.lnk:hover {
		text-decoration: underline;
	}
	@media (min-width: 1024px) {
		.lg-hide {
			display: none;
		}
	}
</style>
