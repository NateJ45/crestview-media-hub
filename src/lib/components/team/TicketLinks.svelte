<script lang="ts">
	// The foot of the next-Sunday ticket: the ways into the day (checklist, team, order). Always
	// there, also in the evening after today's services end, when they point at the next Sunday.
	import { Button } from '../ui/index.js';

	let {
		checklist = null,
		swap = ''
	}: {
		/** The checklist for this Sunday; `steps` 0 (nothing to tick yet) leaves the count off. */
		checklist?: { href: string; done: number; steps: number } | null;
		/** Where "Offer a swap" for this Sunday goes, '' for none. */
		swap?: string;
	} = $props();
</script>

<nav class="ways" aria-label="For this Sunday">
	{#if checklist}
		<Button variant="quiet" href={checklist.href} icon="list">
			My checklist{checklist.steps > 0 ? `, ${checklist.done} of ${checklist.steps}` : ''}
		</Button>
	{/if}
	<Button variant="quiet" href="/my/this-sunday" icon="team">Who's on</Button>
	<Button variant="quiet" href="/my/this-sunday/order" icon="slides">Order of service</Button>
	{#if swap}<Button variant="quiet" href={swap} icon="route">Offer a swap</Button>{/if}
</nav>

<style>
	/* Two by two on a phone (four stacked rows were 200px), one row from 720px. */
	.ways {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0 var(--s-2);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.ways :global(.btn) {
		justify-content: flex-start;
		padding-inline: var(--s-2);
	}
	@media (min-width: 720px) {
		.ways {
			display: flex;
			flex-wrap: wrap;
			gap: var(--s-1) var(--s-3);
		}
	}
</style>
