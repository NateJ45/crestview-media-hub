<script lang="ts">
	// "Your learning": the last six weeks as a row of marks (a filled one for a week you learned
	// something, the current week outlined), kind words, and what the whole team did this month.
	// A weekly rhythm, not a daily streak: nobody is told off for a quiet week.
	import { Card } from '#lib/components/ui/index.js';
	import type { RhythmWeek } from '#lib/learning-rhythm.js';

	let { weeks, words, teamMonth }: { weeks: RhythmWeek[]; words: string; teamMonth: number } =
		$props();

	const label = (w: RhythmWeek) => {
		const d = new Date(`${w.week}T00:00:00Z`).toLocaleDateString('en-US', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
		const what = w.count ? `${w.count} done` : 'nothing yet';
		return `${w.current ? 'This week' : `Week of ${d}`}: ${what}`;
	};
	const active = $derived(weeks.filter((w) => w.count > 0).length);
</script>

<Card title="Your learning" level={2}>
	<div class="wrap">
		<p class="words">{words}</p>
		<ol class="weeks" role="list" aria-label="The last {weeks.length} weeks">
			{#each weeks as w (w.week)}
				<li class:on={w.count > 0} class:now={w.current} title={label(w)}>
					<span class="dot" aria-hidden="true">{w.count > 0 ? w.count : ''}</span>
					<span class="wk">{w.current ? 'This week' : ''}</span>
					<span class="visually-hidden">{label(w)}</span>
				</li>
			{/each}
		</ol>
		<p class="small">
			{active} of the last {weeks.length} weeks with some learning.
			{#if teamMonth > 0}
				The team has finished {teamMonth}
				{teamMonth === 1 ? 'lesson' : 'lessons'} this month.
			{/if}
		</p>
	</div>
</Card>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.words {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.weeks {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.weeks li {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
	}
	/* The last mark carries the one label: both end at the card's own edge, never past it. */
	.weeks li:last-child {
		justify-items: end;
	}
	.dot {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: 2px solid var(--ln);
		font-weight: var(--w-bold);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
		transition:
			background-color var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.on .dot {
		border-color: var(--acc);
		background: var(--accbg);
		color: var(--acc);
	}
	.now .dot {
		outline: 2px dashed var(--acc);
		outline-offset: 2px;
	}
	.now.on .dot {
		background: var(--acc);
		color: var(--btnink);
		transform: scale(1.06);
	}
	.wk {
		min-height: 1.2em;
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
		.now.on .dot {
			transform: none;
		}
	}
</style>
