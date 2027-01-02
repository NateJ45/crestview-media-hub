<script lang="ts">
	// A month with a dot on every service date (DESIGN.md "The services list"). Each service date is
	// a link to its page; with `onpick` the days are buttons that choose dates instead, several at a
	// time. The dot is never alone: a service date says so to a screen reader, and a key says it
	// under the month. Days away are never marked or pressed here: that is My Schedule's month.
	import { untrack } from 'svelte';
	import { IconButton } from '#lib/components/ui/index.js';
	import { monthGrid, monthWords, shiftMonth } from '#lib/home/my-home.js';
	import { dayTitle } from '#lib/service-page.js';

	let {
		today,
		days,
		date = '',
		start = '',
		hrefFor,
		onselect,
		picked,
		onpick,
		min = '',
		max = ''
	}: {
		today: string;
		/** Service dates, oldest first. */
		days: readonly string[];
		/** The date the page is on. */
		date?: string;
		/** The date whose month it opens on; default `date`, else today. */
		start?: string;
		hrefFor?: (date: string) => string;
		/** After a date's link is followed (a popover closes). */
		onselect?: () => void;
		/** Choosing dates: the chosen ones, and what a press does. */
		picked?: readonly string[];
		onpick?: (date: string) => void;
		/** Choosing dates: the first and last that may be. */
		min?: string;
		max?: string;
	} = $props();

	const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
	const dots = $derived(new Set(days));
	const chosen = $derived(new Set(picked ?? []));
	let ym = $state(untrack(() => (start || date || today).slice(0, 7)));
	const grid = $derived(monthGrid(ym, new Map(), today));
	const first = $derived((onpick ? min || today : (days[0] ?? today)).slice(0, 7));
	const last = $derived((onpick ? max || today : (days.at(-1) ?? today)).slice(0, 7));
	const mayPick = (d: string) => (!min || d >= min) && (!max || d <= max);
</script>

<div class="cal">
	<div class="nav">
		<span class="flip">
			<IconButton
				icon="chevron"
				label="Earlier month"
				disabled={ym <= first}
				onclick={() => (ym = shiftMonth(ym, -1))}
			/>
		</span>
		<span class="month" aria-live="polite">{monthWords(ym)}</span>
		<IconButton
			icon="chevron"
			label="Later month"
			disabled={ym >= last}
			onclick={() => (ym = shiftMonth(ym, 1))}
		/>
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
							{#if c.date && onpick && mayPick(c.date)}
								{@const d = c.date}
								<button
									type="button"
									class="day"
									class:today={c.today}
									class:plain={!dots.has(d)}
									aria-pressed={chosen.has(d)}
									aria-label="{dayTitle(d)}{dots.has(d) ? ', service day' : ''}"
									onclick={() => onpick(d)}
								>
									{c.day}{#if dots.has(d)}<span class="dot" aria-hidden="true"></span>{/if}
								</button>
							{:else if c.date && hrefFor && (dots.has(c.date) || c.date === date)}
								<a
									class="day"
									class:today={c.today}
									href={hrefFor(c.date)}
									aria-current={c.date === date ? 'page' : undefined}
									aria-label="{dayTitle(c.date)}, service day"
									onclick={onselect}
								>
									{c.day}<span class="dot" aria-hidden="true"></span>
								</a>
							{:else if c.date}
								<span class="day plain" class:off={!!onpick} class:today={c.today}>{c.day}</span>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="key"><span class="dot" aria-hidden="true"></span> Service day</p>
</div>

<style>
	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--s-2);
	}
	.flip {
		display: inline-grid;
		transform: scaleX(-1);
	}
	.month {
		font-weight: var(--w-semi);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}
	th {
		padding-bottom: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	td {
		padding: 0;
		text-align: center;
	}
	.day {
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		min-height: var(--btn-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		text-decoration: none;
	}
	@media (pointer: coarse) {
		.day {
			min-height: var(--btn-h-lg);
		}
	}
	button.day {
		cursor: pointer;
	}
	/* Never on the picked day: its light number would be on a light ground. */
	a.day:hover:not([aria-current]),
	button.day:hover:not([aria-pressed='true']) {
		background: var(--sf2);
	}
	.day.plain {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	/* Choosing dates: the days that can be chosen are full ink, the rest are struck through. */
	button.day.plain:not([aria-pressed='true']) {
		color: var(--ink);
	}
	.day.off {
		color: var(--ink3);
		text-decoration: line-through;
	}
	.day.today {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ink3);
	}
	.day[aria-current],
	.day[aria-pressed='true'] {
		background: var(--btn);
		color: var(--btnink);
		font-weight: var(--w-semi);
	}
	.day:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.dot {
		display: inline-block;
		width: var(--s-1);
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--acc);
	}
	.day .dot {
		position: absolute;
		bottom: var(--s-1);
	}
	.day[aria-current] .dot,
	.day[aria-pressed='true'] .dot {
		background: currentColor;
	}
	.key {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
