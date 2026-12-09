<script lang="ts">
	// The AV Today's "Sheet and hub" card (step A3, docs/REFERENCE.md "AV rota in the hub"): the
	// pull's last comparison of the rota Sheet with the hub's AV tables, and how long they have
	// agreed ("clean since", the go signal for the cutover). Calm words, never red. Shows only;
	// never a write. AV leaders only (the page checks). The page lists each difference.
	import Card from '#lib/components/ui/Card.svelte';
	import {
		overlapFigure,
		overlapLead,
		overlapLine,
		type OverlapView
	} from '#lib/av-check-words.js';

	interface Props {
		overlap: OverlapView | null;
		/** "Mon, Dec 7, 9:05 PM" for a timestamp. */
		stamp: (iso: string) => string;
		/** "5 minutes ago" for a timestamp. */
		ago: (iso: string) => string;
		now: number;
		/** Link to the full list (off on the list page itself). */
		link?: boolean;
		class?: string;
		/** The sign-in check (step A4, av-access.ts): names compared and how many differ. */
		signIn?: { checked: number; differ: number } | null;
	}
	let { overlap, stamp, ago, now, link = true, class: extra = '', signIn = null }: Props = $props();

	// The headline carries a clean run's date, so the figure is left off then.
	const lead = $derived(overlapLead(overlap, stamp, now));
	const figure = $derived(
		overlap && overlap.total === 0 && overlap.cleanSince ? undefined : overlapFigure(overlap, now)
	);
</script>

<Card
	class={extra}
	sem="av-overlap"
	title="Sheet and hub"
	{figure}
	link={link && overlap ? { href: '/admin/rota-check', label: 'See each difference' } : undefined}
>
	<p class="lead">{lead}</p>
	<p class="quiet">
		{overlapLine(overlap)}
		{#if overlap?.checkedAt}Last checked {ago(overlap.checkedAt).toLowerCase()}.{/if}
	</p>
	{#if signIn}
		<p class="quiet">
			Sign-in: {signIn.checked} names checked, {signIn.differ === 0
				? 'the same answer from the hub and the Sheet for every one.'
				: `${signIn.differ} would get a different answer from the hub.`}
		</p>
	{/if}
</Card>

<style>
	.lead {
		margin: 0 0 var(--s-2);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--ink);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
</style>
