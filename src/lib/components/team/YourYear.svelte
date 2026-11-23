<script lang="ts">
	// "Your year" on My Sundays: your own numbers only (served so far, still ahead), the year as
	// a strip of service days, and a gentle pace line against your own "max per month". Never
	// red, never anyone else's numbers.
	import { Button, Card, YearStrip } from '#lib/components/ui/index.js';
	import type { MyYearCard } from '#lib/server/my-dashboard.js';

	let { year, today }: { year: MyYearCard; today: string } = $props();
	const sundays = (n: number) => (n === 1 ? 'Sunday' : 'Sundays');
</script>

<Card title="Your year" figure={String(year.year)}>
	<div class="yy">
		<dl class="nums">
			<div>
				<dt>Served so far</dt>
				<dd><strong>{year.served}</strong> {sundays(year.served)}</dd>
			</div>
			<div>
				<dt>Still ahead in {year.year}</dt>
				<dd><strong>{year.ahead}</strong> {sundays(year.ahead)}</dd>
			</div>
		</dl>
		{#if year.days.length}
			<YearStrip days={year.days} {today} label="Your service days in {year.year}" />
		{:else}
			<p class="sub">No Sundays on the rota for {year.year} yet.</p>
		{/if}
		{#if year.pace}
			<div class="pace">
				<p>{year.pace.text}</p>
				{#if year.pace.over}
					<Button variant="secondary" href="/my/details#away">Tell us days you'll be away</Button>
				{/if}
			</div>
		{/if}
	</div>
</Card>

<style>
	.yy {
		display: grid;
		gap: var(--s-4);
	}
	.nums {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-8);
		margin: 0;
	}
	.nums dt {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.nums dd {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
	}
	.nums strong {
		color: var(--ink);
		font-size: var(--t-2xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.pace {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		padding-block-start: var(--s-3);
		border-block-start: 1px solid var(--ln);
	}
	.pace p,
	.sub {
		margin: 0;
		color: var(--ink2);
		max-inline-size: 60ch;
	}
</style>
