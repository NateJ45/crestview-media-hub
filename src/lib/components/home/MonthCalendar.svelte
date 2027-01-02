<script lang="ts">
	// A month with the person's dates marked: filled = on, ring = waiting for an answer, struck
	// through = away (a mark is never colour alone: the legend names all three and each day's name
	// says it). Days away are pressed on it (docs/REFERENCE.md "Away dates on My Schedule"): a day, or
	// several, then one button in the bar under it (AwayBar) saves them; an away day pressed is taken
	// back. Nothing here needs a drag: a stretch is its first and its last day. Without `away`
	// (someone on no rota that keeps away days) the month only shows, and its days link.
	// One tab stop, then arrows, Home, End, Page Up and Page Down. From 1600px two months sit side by
	// side (the second hidden below that).
	import { tick } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { plusDays, type AwayItem, type AwayMonth, type DayPlan } from '#lib/away-days.js';
	import { AwayPicks, type AwaySave } from '#lib/home/away-picks.svelte.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { dayDate, longDate } from '#lib/team.js';
	import { DUR, prefersReducedMotion } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import { dateHref } from '#lib/home/my-home.js';
	import { monthGrid, monthWords, shiftMonth, type Mark, type MonthCell } from '#lib/month-grid.js';
	import AwayBar from './AwayBar.svelte';
	import AwayList from './AwayList.svelte';
	import HomeSection from './HomeSection.svelte';

	let {
		today,
		marked,
		plans = new Map(),
		away = null,
		cantHere,
		oncant
	}: {
		today: string;
		marked: Map<string, Mark>;
		/** What they already have on each day. */
		plans?: ReadonlyMap<string, DayPlan>;
		/** Their own days away, and the action that saves them; null: the month only shows. */
		away?: AwayMonth | null;
		/** Whether the page can open the leaders' form for this row; its own page otherwise. */
		cantHere?: (rowId: string) => boolean;
		oncant?: (rowId: string) => void;
	} = $props();

	const monthsFrom = (a: string, b: string) =>
		(Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 +
		Number(b.slice(5, 7)) -
		Number(a.slice(5, 7));
	const first = $derived(today.slice(0, 7));
	// Only a person's own days away go a year ahead; a month that only shows keeps the weeks loaded.
	const last = $derived(away?.last ?? `${shiftMonth(first, 2)}-01`);
	let by = $state(0);
	const ym = $derived(shiftMonth(first, by));
	const grid = $derived(monthGrid(ym, marked, today));
	const ym2 = $derived(shiftMonth(ym, 1));
	const grid2 = $derived(monthGrid(ym2, marked, today));
	const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
	const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const words: Record<Mark, string> = {
		on: 'you are on',
		wait: 'waiting for your answer',
		away: 'away'
	};

	const picks = new AwayPicks(
		() => away,
		() => plans
	);
	let busy = $state(false);
	const can = (d: string) => !!away && d >= today && d <= last;
	const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
	const isAway = (d: string, mark: Mark | null) =>
		picks.add.has(d) ? !picks.held(d) : mark === 'away' && !picks.back.has(d);

	const send = (s: AwaySave) =>
		postAction(away!.action, {
			add: s.add.join(','),
			back: s.back.join(','),
			reason: s.reason,
			// Only when the words beside the box said so; without it the reason is stored as theirs alone.
			...(s.leadersSee ? { seen: 'leaders' } : {})
		});

	const within = () => !!root?.contains(document.activeElement);
	/** The bar, and a day in the list, go once pressed: someone who was in them is put back on the month. */
	async function backTo(d: string) {
		await tick();
		if (!within())
			root?.querySelector<HTMLElement>(`[data-day="${d}"]`)?.focus({ preventScroll: true });
	}
	function clear() {
		const was = within();
		const to = picks.look || cursor || stop;
		picks.clear();
		if (was) void backTo(to);
	}

	async function save(s: AwaySave) {
		if (!away || busy) return;
		// Read before the buttons go quiet, which drops their focus.
		const was = within();
		busy = true;
		const undo = picks.undoOf(s);
		const kept = s.add.filter((d) => picks.held(d));
		try {
			await send(s);
			picks.clear();
			const say = [
				s.add.length > kept.length ? `${days(s.add.length - kept.length)} marked away.` : '',
				s.back.length ? `${days(s.back.length)} taken back.` : '',
				kept.length ? `You still have a job on ${kept.map(dayDate).join(' and ')}.` : ''
			];
			toast.show({
				message: say.filter(Boolean).join(' '),
				tone: 'ok',
				undo: async () => {
					try {
						for (const u of undo) await send(u);
					} catch (e) {
						toast.show({ message: (e as Error).message, tone: 'error' });
					}
				}
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
		busy = false;
		if (was) await backTo(cursor || stop);
	}
	const takeBack = (i: AwayItem) => save({ add: [], back: i.days, reason: '', leadersSee: false });

	// ---------- Keyboard ----------
	let cursor = $state('');
	/** The one day Tab lands on: where the arrows last were, else today, else the month's first. */
	const stop = $derived(
		cursor.startsWith(ym) || cursor.startsWith(ym2) ? cursor : ym === first ? today : `${ym}-01`
	);
	let root = $state<HTMLElement>();
	let dock = $state<HTMLElement>();
	/** The bar never hides the day just pressed or reached: the page moves up by what it covers. */
	async function clearOfBar(d: string) {
		await tick();
		// Once the bar has opened to its full height.
		setTimeout(() => {
			const cell = root?.querySelector<HTMLElement>(`[data-day="${d}"]`);
			if (!cell || !dock) return;
			const under = cell.getBoundingClientRect().bottom - dock.getBoundingClientRect().top;
			if (under > 0)
				window.scrollBy({ top: under + 8, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
		}, DUR.move);
	}
	/** The same day `n` months on, or that month's last day. */
	function sameDay(d: string, n: number): string {
		const to = shiftMonth(d.slice(0, 7), n);
		const end = plusDays(`${shiftMonth(to, 1)}-01`, -1);
		const same = `${to}-${d.slice(8, 10)}`;
		return same < end ? same : end;
	}
	async function move(e: KeyboardEvent, d: string) {
		const week = new Date(`${d}T12:00:00Z`).getUTCDay();
		const keys: Record<string, () => string> = {
			ArrowLeft: () => plusDays(d, -1),
			ArrowRight: () => plusDays(d, 1),
			ArrowUp: () => plusDays(d, -7),
			ArrowDown: () => plusDays(d, 7),
			Home: () => plusDays(d, -week),
			End: () => plusDays(d, 6 - week),
			PageUp: () => sameDay(d, -1),
			PageDown: () => sameDay(d, 1)
		};
		if (!keys[e.key] || e.ctrlKey || e.metaKey || e.altKey) return;
		e.preventDefault();
		let next = keys[e.key]();
		if (next < today) next = today;
		if (next > last) next = last;
		const find = () => root?.querySelector<HTMLElement>(`[data-day="${next}"]`);
		if (!find()?.offsetParent) by = monthsFrom(first, next);
		cursor = next;
		await tick();
		find()?.focus();
		void clearOfBar(next);
	}

	function label(date: string, c: MonthCell): string {
		const state = picks.add.has(date)
			? picks.held(date)
				? 'picked, but your job that day stays yours'
				: 'picked as away, not saved yet'
			: picks.back.has(date)
				? 'picked to take back, not saved yet'
				: c.mark
					? words[c.mark]
					: '';
		return [longDate(date), state, plans.get(date)?.words, c.today ? 'today' : '']
			.filter(Boolean)
			.join(', ');
	}
	/** Read out as days are picked. */
	const said = $derived(
		picks.look
			? `${longDate(picks.look)}: ${plans.get(picks.look)?.words ?? ''}. Not marked away.`
			: picks.count
				? `${days(picks.count)} picked, not saved yet.`
				: ''
	);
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
				disabled={by >= monthsFrom(first, last)}
				onclick={() => (by += 1)}
			>
				<Icon name="chevron" size={18} />
			</button>
		</div>
		<table role={away ? 'grid' : undefined}>
			<caption class="visually-hidden">{name}</caption>
			<thead>
				<tr>
					{#each WEEK as w, i (i)}<th scope="col" abbr={DAYS[i]}>{w}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each g as row, r (r)}
					<tr>
						{#each row as c, i (i)}
							<td>
								{#if c.date}
									{@const date = c.date}
									{#if can(date)}
										{@const gone = isAway(date, c.mark)}
										<button
											type="button"
											class="cell"
											data-day={date}
											tabindex={date === stop ? 0 : -1}
											aria-pressed={gone}
											aria-label={label(date, c)}
											onclick={() => {
												cursor = date;
												if (!busy) picks.press(date);
												void clearOfBar(date);
											}}
											onkeydown={(e) => move(e, date)}
										>
											<span
												class="day {gone ? 'away' : c.mark === 'away' ? '' : (c.mark ?? '')}"
												class:today={c.today}
												class:picked={picks.add.has(date) ||
													picks.back.has(date) ||
													picks.look === date}
											>
												{c.day}
											</span>
										</button>
									{:else if c.mark === 'on' || c.mark === 'wait'}
										<a
											class="cell"
											href={plans.get(date)?.href ?? dateHref(date)}
											aria-label={label(date, c)}
										>
											<span class="day {c.mark}" class:today={c.today}>{c.day}</span>
										</a>
									{:else}
										<span class="cell past" class:gone={!!away}>
											<span class="day" class:today={c.today}>
												{c.day}{#if c.today}<span class="visually-hidden">, today</span>{/if}
											</span>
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

<div class="months" bind:this={root}>
	<HomeSection title={monthWords(ym)}>
		{@render month(grid, monthWords(ym), false)}
	</HomeSection>
	<div class="second">
		<HomeSection title={monthWords(ym2)}>
			{@render month(grid2, monthWords(ym2), true)}
		</HomeSection>
	</div>
	<p class="key">
		{#if away}Press a day to mark it away.{/if}
		Filled: you are on. Ring: waiting for your answer.{away ? ' Struck through: away.' : ''}
	</p>
	<p class="visually-hidden" aria-live="polite">{said}</p>
	{#if away && (picks.count || picks.look)}
		<div class="dock" bind:this={dock}>
			<AwayBar
				{picks}
				{plans}
				{busy}
				onsave={() => save(picks.save)}
				onclear={clear}
				{cantHere}
				{oncant}
			/>
		</div>
	{/if}
	{#if away?.items.length}
		<div class="list"><AwayList items={away.items} {busy} ontakeback={takeBack} /></div>
	{/if}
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
	.key,
	.dock,
	.list {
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
	.cal {
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		padding: var(--s-2) var(--s-2) var(--s-3);
	}
	.nav {
		display: flex;
		justify-content: space-between;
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
		padding: 0 0 var(--s-1);
	}
	td {
		text-align: center;
		padding: 0;
	}
	/* The whole square is the target; the round mark sits inside it. */
	.cell {
		all: unset;
		box-sizing: border-box;
		display: grid;
		place-items: center;
		width: 100%;
		min-height: var(--tap);
		color: var(--ink);
	}
	button.cell,
	a.cell {
		cursor: pointer;
	}
	.cell.gone {
		color: var(--ink2);
	}
	.cell:focus-visible .day {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.day {
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	button.cell:hover .day:not(.on):not(.away) {
		background: var(--sf2);
	}
	a.cell:hover .day {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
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
	/* Picked, not saved yet. */
	.day.picked {
		outline: var(--ring-w-2) dashed var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.cell:focus-visible .day.picked {
		outline-style: solid;
	}
	.key {
		margin: 0;
		padding-inline: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* The bar stays in view while days are pressed, clear of the phone bar and the music. */
	.dock {
		position: sticky;
		bottom: calc(var(--above-bar) + var(--s-2));
		z-index: var(--z-sticky);
		min-width: 0;
	}
	.list {
		margin-top: var(--s-4);
	}
</style>
