<script lang="ts">
	// The foot of the next-Sunday ticket: the ways into the day (checklist, team, order).
	import { Button } from '../ui/index.js';

	let {
		checklist = null,
		swap = ''
	}: {
		checklist?: { href: string; done: number; steps: number } | null;
		/** Where "Offer a swap" for this Sunday goes, '' for none. */
		swap?: string;
	} = $props();
</script>

<nav class="ways" aria-label="For this Sunday">
	{#if checklist}
		<Button variant="quiet" href={checklist.href} icon="list">
			My checklist, {checklist.done} of {checklist.steps}
		</Button>
	{/if}
	<Button variant="quiet" href="/my/this-sunday" icon="team">Who's on with me</Button>
	<Button variant="quiet" href="/my/this-sunday/order" icon="slides">Order of service</Button>
	{#if swap}<Button variant="quiet" href={swap} icon="route">Offer a swap</Button>{/if}
</nav>

<style>
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
</style>
