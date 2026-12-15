<script lang="ts">
	// A month with the person's dates marked: filled = on, ring = waiting for an answer, struck
	// through = away (a mark is never colour alone: the legend names all three and each day's label
	// says it). Desktop only (from 1024px); a phone has the same dates as rows. The arrows move a
	// month at a time, over the weeks the page has loaded. From 1600px two months sit side by side
	// (the second hidden below that), and a day the person is on or must answer links to its service
	// page.
	import Icon from '#lib/components/Icon.svelte';
	import { longDate } from '#lib/team.js';
	import { dateHref, monthGrid, monthWords, shiftMonth, type Mark } from '#lib/home/my-home.js';
	import HomeSection from './HomeSection.svelte';

	let { today, marked, awayHref }: { today: string; marked: Map<string, Mark>; awayHref: string } =
		$props();

	const first = $derived(today.slice(0, 7));
	let by = $state(0);
	const ym = $derived(shiftMonth(first, by));
	const grid = $derived(monthGrid(ym, marked, today));
	const ym2 = $derived(shiftMonth(ym, 1));
	const grid2 = $derived(monthGrid(ym2, marked, today));
	const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
	const words: Record<Mark, string> = {
		on: 'you are on',
		wait: 'waiting for your answer',
		away: 'away'
	};
</script>

{#snippet month(g: typeof grid, name: string, second: boolean)}
	<div class="cal">
		<div class="nav">
			<button
				type="button"
				class="arrow"
				class:p2={second}
				aria-label="Earlier month"
				disabled={by <= 0}
				onclick={() => (by -= 1)}
			>
				<Icon name="chevron" size={18} />
			</button>
			<button
				type="button"
				class="arrow next"
				class:n1={!second}
				aria-label="Later month"
				disabled={by >= 2}
				onclick={() => (by += 1)}
			>
				<Icon name="chevron" size={18} />
			</button>
		</div>
		<table>
			<caption class="visually-hidden">{name}</caption>
			<thead>
				<tr>
					{#each WEEK as w, i (i)}<th scope="col">{w}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each g as row, r (r)}
					<tr>
						{#each row as c, i (i)}
							<td>
								{#if c.date}
									{@const label = `, ${longDate(c.date)}${c.mark ? `, ${words[c.mark]}` : ''}${c.today ? ', today' : ''}`}
									{#if c.mark === 'on' || c.mark === 'wait'}
										<a class="day link {c.mark}" class:today={c.today} href={dateHref(c.date)}>
											{c.day}<span class="visually-hidden">{label}</span>
										</a>
									{:else}
										<span class="day {c.mark ?? ''}" class:today={c.today}>
											{c.day}<span class="visually-hidden">{label}</span>
										</span>
									{/if}
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/snippet}

<div class="months">
	<HomeSection
		title={monthWords(ym)}
		link={awayHref ? { href: awayHref, label: 'Mark a day away' } : undefined}
	>
		{@render month(grid, monthWords(ym), false)}
	</HomeSection>
	<div class="second">
		<HomeSection title={monthWords(ym2)}>
			{@render month(grid2, monthWords(ym2), true)}
		</HomeSection>
	</div>
	<p class="key">
		Filled: you are on. Ring: waiting for your answer.{awayHref ? ' Struck through: away.' : ''}
	</p>
</div>

<style>
	.months {
		display: grid;
		gap: var(--s-2) var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	.second {
		display: none;
	}
	.key {
		grid-column: 1 / -1;
	}
	/* prettier-ignore */
	@media (min-width: 1600px) { /* raw-ok: first width where two months and the lead fit beside the list; above the 1280 step */
		.months {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.second {
			display: block;
		}
		/* The first month keeps Earlier, the second keeps Later. */
		.arrow.n1,
		.arrow.p2 {
			visibility: hidden;
		}
	}
	.day.link {
		text-decoration: none;
	}
	.day.link:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	.day.link:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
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
