<script lang="ts">
	// The next date the person is on, as the lead card of home (docs/REFERENCE.md "Home"): the date,
	// the job, the service and time, when to be there, who else is on, and the two things they may
	// want next: open that service's page, or say they can't make it (the leaders' form that already
	// exists, never a new write). Only drawn for a date they said yes to.
	import { Button } from '#lib/components/ui/index.js';
	import { cardDate, dateHref, type ComingRow } from '#lib/home/my-home.js';
	import { dayDate } from '#lib/team.js';
	import HomeSection from './HomeSection.svelte';

	let { row, oncant }: { row: ComingRow; oncant?: (cardId: string) => void } = $props();
</script>

<HomeSection title="Next on">
	<article class="lead">
		<h3 class="date">
			{cardDate(row.date)}<span class="visually-hidden"> ({dayDate(row.date)})</span>
		</h3>
		<p class="job">{row.title}</p>
		{#if row.sub}<p class="sub">{row.sub}</p>{/if}
		{#if row.arrive}<p class="sub">Be there by {row.arrive}</p>{/if}
		{#if row.others.length}
			<p class="others"><span class="k">On with you</span> {row.others.join(', ')}</p>
		{/if}
		<div class="btns">
			{#if row.cardId && oncant}
				<Button variant="quiet" onclick={() => oncant(row.cardId!)}>I can't make it</Button>
			{/if}
			<Button variant="secondary" href={dateHref(row.date)}>Open this service</Button>
		</div>
	</article>
</HomeSection>

<style>
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-4);
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
	.date {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--ink);
	}
	.job {
		margin: var(--s-2) 0 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.sub,
	.others {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.others {
		margin-top: var(--s-2);
	}
	.k {
		color: var(--ink3);
		margin-inline-end: var(--s-1);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
</style>
