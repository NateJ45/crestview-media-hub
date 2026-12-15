<script lang="ts">
	// A month with the person's dates marked: filled = on, ring = waiting for an answer, struck
	// through = away (a mark is never colour alone: the legend names all three and each day's label
	// says it). Desktop only (from 1024px); a phone has the same dates as rows. The arrows move a
	// month at a time, over the weeks the page has loaded.
	import Icon from '#lib/components/Icon.svelte';
	import { longDate } from '#lib/team.js';
	import { monthGrid, monthWords, shiftMonth, type Mark } from '#lib/home/my-home.js';
	import HomeSection from './HomeSection.svelte';

	let { today, marked, awayHref }: { today: string; marked: Map<string, Mark>; awayHref: string } =
		$props();

	const first = $derived(today.slice(0, 7));
	let by = $state(0);
	const ym = $derived(shiftMonth(first, by));
	const grid = $derived(monthGrid(ym, marked, today));
	const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
	const words: Record<Mark, string> = {
		on: 'you are on',
		wait: 'waiting for your answer',
		away: 'away'
	};
</script>

<HomeSection title={monthWords(ym)} link={{ href: awayHref, label: 'Mark a day away' }}>
	<div class="cal">
		<div class="nav">
			<button
				type="button"
				class="arrow"
				aria-label="Earlier month"
				disabled={by <= 0}
				onclick={() => (by -= 1)}
			>
				<Icon name="chevron" size={18} />
			</button>
			<button
				type="button"
				class="arrow next"
				aria-label="Later month"
				disabled={by >= 2}
				onclick={() => (by += 1)}
			>
				<Icon name="chevron" size={18} />
			</button>
		</div>
		<table>
			<caption class="visually-hidden">{monthWords(ym)}</caption>
			<thead>
				<tr>
					{#each WEEK as w, i (i)}<th scope="col">{w}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each grid as row, r (r)}
					<tr>
						{#each row as c, i (i)}
							<td>
								{#if c.date}
									<span class="day {c.mark ?? ''}" class:today={c.today}>
										{c.day}
										<span class="visually-hidden">
											, {longDate(c.date)}{c.mark ? `, ${words[c.mark]}` : ''}{c.today
												? ', today'
												: ''}
										</span>
									</span>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="key">Filled: you are on. Ring: waiting for your answer. Struck through: away.</p>
</HomeSection>

<style>
	.cal {
		position: relative;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.nav {
		display: flex;
		justify-content: space-between;
		margin-bottom: var(--s-1);
	}
	.arrow {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border-radius: var(--r-pill);
		color: var(--ink2);
		transform: rotate(180deg);
	}
	.arrow.next {
		transform: none;
	}
	.arrow:hover:not(:disabled) {
		background: var(--sf2);
	}
	.arrow:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.arrow:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}
	th {
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink2);
		padding-bottom: var(--s-2);
	}
	td {
		text-align: center;
		padding: var(--s-h) 0;
	}
	.day {
		display: inline-grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.day.on {
		background: var(--btn);
		color: var(--btnink);
		font-weight: var(--w-semi);
	}
	.day.wait {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--warn);
		font-weight: var(--w-semi);
	}
	.day.away {
		background: var(--sf2);
		color: var(--ink2);
		text-decoration: line-through;
	}
	.day.today:not(.on):not(.wait) {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ink3);
	}
	.key {
		margin: 0;
		padding-inline: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
