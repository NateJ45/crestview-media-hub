<script lang="ts">
	// The service page's date button: a month with a dot on every service date, each a link to that
	// day's page (the view you are on is kept). A popover under the button; on touch or a narrow
	// window the shared Sheet. The dot is never alone: a service date is a link and says so, and any
	// other day is plain text.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { IconButton, Sheet } from '#lib/components/ui/index.js';
	import { monthGrid, monthWords, shiftMonth } from '#lib/home/my-home.js';
	import { dayTitle } from '#lib/service-page.js';

	let {
		date,
		today,
		days,
		hrefFor
	}: {
		date: string;
		today: string;
		/** Service dates, oldest first. */
		days: string[];
		hrefFor: (date: string) => string;
	} = $props();

	const uid = $props.id();
	const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
	const dots = $derived(new Set(days));
	let moved = $state(0);
	const ym = $derived(shiftMonth(date.slice(0, 7), moved));
	const grid = $derived(monthGrid(ym, new Map(), today));
	const first = $derived((days[0] ?? date).slice(0, 7));
	const last = $derived((days.at(-1) ?? date).slice(0, 7));

	let asSheet = $state(false);
	let sheet = $state(false);
	let open = $state(false);
	let btn = $state<HTMLButtonElement>();
	let pop = $state<HTMLElement>();
	let at = $state({ top: 0, left: 0 });
	onMount(() => {
		const mq = matchMedia('(pointer: coarse), (max-width: 639px)');
		const set = () => (asSheet = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	function toggle() {
		moved = 0;
		if (asSheet) return void (sheet = true);
		if (!pop || !btn) return;
		if (open) return pop.hidePopover();
		pop.showPopover();
		const r = btn.getBoundingClientRect();
		at = {
			top: r.bottom + 6,
			left: Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))
		};
		pop.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
	}
	function shut() {
		pop?.hidePopover();
		sheet = false;
	}
</script>

<svelte:window onresize={() => open && pop?.hidePopover()} />

{#snippet calendar()}
	<div class="cal">
		<div class="nav">
			<span class="flip">
				<IconButton
					icon="chevron"
					label="Earlier month"
					disabled={ym <= first}
					onclick={() => moved--}
				/>
			</span>
			<span class="month" aria-live="polite">{monthWords(ym)}</span>
			<IconButton
				icon="chevron"
				label="Later month"
				disabled={ym >= last}
				onclick={() => moved++}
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
								{#if c.date && (dots.has(c.date) || c.date === date)}
									<a
										class="day"
										class:today={c.today}
										href={hrefFor(c.date)}
										aria-current={c.date === date ? 'page' : undefined}
										aria-label="{dayTitle(c.date)}, service day"
										onclick={shut}
									>
										{c.day}<span class="dot" aria-hidden="true"></span>
									</a>
								{:else if c.date}
									<span class="day plain" class:today={c.today}>{c.day}</span>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="key"><span class="dot" aria-hidden="true"></span> Service day</p>
	</div>
{/snippet}

<button
	bind:this={btn}
	type="button"
	class="open"
	aria-haspopup="dialog"
	aria-expanded={open || sheet}
	aria-controls="cal-{uid}"
	onclick={toggle}
>
	<Icon name="calendar" size={18} />
	<span>Change date</span>
</button>

{#if asSheet}
	<Sheet bind:open={sheet} title="Change date">{@render calendar()}</Sheet>
{:else}
	<div
		bind:this={pop}
		id="cal-{uid}"
		class="pop"
		popover="auto"
		role="dialog"
		aria-label="Change date"
		style:top="{at.top}px"
		style:left="{at.left}px"
		ontoggle={(e) => (open = e.newState === 'open')}
	>
		{@render calendar()}
	</div>
{/if}

<style>
	.open {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding-inline: var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
		cursor: pointer;
	}
	@media (pointer: coarse) {
		.open {
			min-height: var(--btn-h-lg);
		}
	}
	.open:hover {
		background: var(--sf2);
	}
	.open:focus-visible,
	.day:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.pop {
		position: fixed;
		inset: auto;
		margin: 0;
		width: 19rem;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
	}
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
		min-height: var(--btn-h);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		text-decoration: none;
	}
	a.day:hover {
		background: var(--sf2);
	}
	.day.plain {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.day.today {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ink3);
	}
	.day[aria-current] {
		background: var(--btn);
		color: var(--btnink);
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
	.day[aria-current] .dot {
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
