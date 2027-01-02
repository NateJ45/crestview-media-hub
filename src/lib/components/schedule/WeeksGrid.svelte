<script lang="ts">
	// Many weeks (DESIGN.md "Many weeks"): dates across, the order and the teams down. A few service
	// days open first; "Earlier dates" and "Later dates" add more beside them. Each service is a
	// column of its own, keyed by its rota row and service, so two special services on one day are two
	// columns. Everyone reads it; a leader also fills a gap or opens a person where they are, in the
	// service page's own panel with its own writes (`PickPeople`, `PersonPanel`), posted to that
	// date's page. For anybody else "1 needed" and a name still answer a press: a place they may take
	// themselves is offered (`TakePlace`), and the rest say who can change it (`writeToLeads`).
	// Nobody is dragged and nothing is changed in bulk here.
	// The page never moves sideways: the grid scrolls inside its own box. On a phone the job names sit
	// in the cells, one Sunday's two services fill the width, and the scroll stops at each date.
	import { onDestroy, tick, untrack } from 'svelte';
	import {
		Button,
		EmptyState,
		Skeleton,
		StatusChip,
		StatusKey,
		WhoCan
	} from '#lib/components/ui/index.js';
	import LeadWait from '#lib/components/service/LeadWait.svelte';
	import { LeadReader } from '#lib/components/service/lead-reader.svelte.js';
	import PersonPanel from '#lib/components/service/PersonPanel.svelte';
	import PickPeople from '#lib/components/service/PickPeople.svelte';
	import ServiceLayout from '#lib/components/service/ServiceLayout.svelte';
	import { servicePanel } from '#lib/components/service/service-panel.svelte.js';
	import TakePlace from '#lib/components/service/TakePlace.svelte';
	import {
		ORDER_WORDS,
		cellWords,
		cellsOf,
		columnWords,
		filledWords,
		rowsOf,
		type WeekCell,
		type WeekDate,
		type WeekService,
		type WeeksData
	} from '#lib/many-weeks.js';
	import {
		dayTitle,
		ledBy,
		neededWords,
		orderPath,
		serviceFromParam,
		servicePath,
		type CardTeam,
		type PersonSeat
	} from '#lib/service-page.js';
	import type { OpenJob } from '#lib/server/slot-offers.js';
	import { dayDateIn } from '#lib/team.js';
	import { namesInWords } from '#lib/who-can.js';
	import { writeToLeads } from '#lib/write-leads.svelte.js';

	let {
		stamp,
		today,
		past = false,
		from = '',
		profiles = false
	}: {
		/** Changes whenever the page's data does (a save, an Undo, someone else's change). */
		stamp: unknown;
		today: string;
		/** Opens on the dates before today. */
		past?: boolean;
		/** Opens on this date. */
		from?: string;
		/** The viewer may open people's pages. */
		profiles?: boolean;
	} = $props();

	let weeks = $state.raw<WeeksData | null>(null);
	let phase = $state<'loading' | 'ready' | 'failed'>('loading');
	let adding = $state<'' | 'earlier' | 'later'>('');
	let every = $state(false);
	let problem = $state('');
	let box = $state<HTMLElement>();

	const dates = $derived(weeks?.dates ?? []);
	const services = $derived(dates.flatMap((d) => d.services.map((s) => ({ d, s }))));
	const teams = $derived(rowsOf(dates));
	const range = $derived.by(() => {
		if (!dates.length) return '';
		const [a, z] = [dates[0].date, dates[dates.length - 1].date].map((d) => dayDateIn(d, today));
		return a === z ? a : `${a} to ${z}`;
	});

	// ---------- reading a span ----------
	async function getJson<T>(at: string): Promise<T> {
		const r = await fetch(at);
		if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error('not read');
		return r.json();
	}
	const read = (query: Record<string, string>) =>
		getJson<WeeksData>(`/my/schedule/weeks?${new URLSearchParams(query)}`);
	/** The newest request wins; an older answer that lands late is dropped. */
	let turn = 0;
	let gone = false;
	onDestroy(() => (gone = true));

	async function open() {
		const mine = ++turn;
		phase = 'loading';
		try {
			const w = await read(from ? { from } : past ? { before: today } : {});
			if (mine !== turn || gone) return;
			weeks = w;
			phase = 'ready';
			await tick();
			if (past && !from && box) box.scrollLeft = box.scrollWidth;
		} catch {
			if (mine === turn && !gone) phase = 'failed';
		}
	}

	/** What is on screen, read again in one request; the old rows stay until the new ones are in. */
	async function refresh() {
		if (!dates.length) return open();
		const mine = ++turn;
		try {
			const w = await read({ from: dates[0].date, to: dates[dates.length - 1].date });
			if (mine !== turn || gone) return;
			const at = document.activeElement?.closest<HTMLElement>('[data-cell]');
			const cell = at && box?.contains(at) ? at.dataset.cell : '';
			weeks = w;
			await tick();
			// The button in focus can go with the gap it filled: the place it was in keeps the focus.
			if (cell && !box?.contains(document.activeElement))
				[...(box?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])]
					.find((c) => c.dataset.cell === cell)
					?.focus({ preventScroll: true });
		} catch {
			// The save itself went in and said so; the next change or visit reads it again.
		}
	}

	async function more(way: 'earlier' | 'later') {
		const old = weeks;
		if (adding || !old?.[way]) return;
		adding = way;
		problem = '';
		const mine = ++turn;
		try {
			const w = await read(
				way === 'later' ? { after: dates[dates.length - 1].date } : { before: dates[0].date }
			);
			if (gone) return;
			const now = weeks ?? old;
			const have = new Set(now.dates.map((d) => d.date));
			const fresh = w.dates.filter((d) => !have.has(d.date));
			const was = { width: box?.scrollWidth ?? 0, left: box?.scrollLeft ?? 0 };
			weeks =
				way === 'later'
					? { ...now, dates: [...now.dates, ...fresh], later: w.later }
					: { ...now, dates: [...fresh, ...now.dates], earlier: w.earlier };
			// A save landed while these were on their way: read the whole span once more.
			if (mine !== turn) void refresh();
			await tick();
			if (!box || !fresh.length) return;
			// Earlier dates go in at the left without moving what was being read, then come into view.
			if (way === 'earlier') box.scrollLeft = was.left + box.scrollWidth - was.width;
			toDate(way === 'later' ? fresh[0].date : fresh[fresh.length - 1].date);
		} catch {
			problem = 'Those dates did not come. Check your connection, then try again.';
		} finally {
			adding = '';
		}
	}
	/** Brings a date to the left edge of the box, beside the job names. Never moves the page. */
	function toDate(date: string) {
		const head = box?.querySelector<HTMLElement>(`[data-date="${date}"]`);
		if (!box || !head) return;
		const names = box.querySelector<HTMLElement>('.corner')?.offsetWidth ?? 0;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		box.scrollTo({ left: head.offsetLeft - names, behavior: still ? 'auto' : 'smooth' });
	}

	let seen: unknown;
	$effect(() => {
		const s = stamp;
		const before = seen;
		seen = s;
		untrack(() => {
			if (before === undefined) void open();
			else if (s !== before) {
				void refresh();
				lead.stale();
				if (picked && servicePanel.open) void lead.read();
			}
		});
	});

	// ---------- filling in place ----------
	const leads = (team: CardTeam, d: WeekDate) => !d.past && !!weeks?.leads.includes(team);
	let picked = $state.raw<{
		date: string;
		service: WeekService;
		team: CardTeam;
		job: string;
		seats: PersonSeat[];
	} | null>(null);
	const lead = new LeadReader();
	const path = $derived(picked ? servicePath(picked.date) : '');
	const first = (n: string) => n.trim().split(/\s+/)[0] ?? '';
	const where = (d: string, s: WeekService) => `${dayDateIn(d, today)}, ${columnWords(s)}`;

	let drew = false;
	function done() {
		lead.drop();
		servicePanel.close();
	}
	onDestroy(() => drew && servicePanel.close());
	function show(d: WeekDate, team: CardTeam, job: string, c: WeekCell, one?: PersonSeat) {
		const seats = one ? [one] : [...c.open, ...c.optional];
		picked = { date: d.date, service: c.service, team, job, seats };
		drew = true;
		const at = where(d.date, c.service);
		servicePanel.show({
			title: one ? one.name : job,
			subtitle: one
				? `${job}, ${at}`
				: `${at}, ${c.open.length ? neededWords(c.open.length) : 'optional'}`,
			body: one ? personBody : pickBody
		});
		void lead.open(d.date);
	}

	/** Every open place of the job at once; one that someone said no to is handled by itself. */
	const pickSeats = $derived.by(() => {
		const p = picked;
		if (!p) return [];
		const all = p.seats.flatMap((s) => lead.seat(p.service.rowId, s.key) ?? []);
		const free = all.filter((s) => !s.person);
		return free.length ? free : all.slice(0, 1);
	});
	const person = $derived(
		picked?.seats.length === 1 ? lead.seat(picked.service.rowId, picked.seats[0].key) : null
	);
	/** When the person was reminded today; null where nobody can be: a day that is over, a hub team. */
	const reminded = $derived.by(() => {
		const card = picked && lead.part?.cards[`${picked.service.rowId}|${picked.team}`];
		const over = dates.find((d) => d.date === picked?.date)?.past;
		return card && person && !over ? (card.reminded[person.person] ?? '') : null;
	});
	const also = $derived.by(() => {
		const p = picked;
		const held = person?.person;
		if (!p || !held) return [];
		return (dates.find((d) => d.date === p.date)?.services ?? []).flatMap((s) =>
			s.teams.flatMap((t) =>
				t.seats
					.filter((x) => {
						const l = lead.seat(s.rowId, x.key);
						return l && l.key !== person?.key && l.person === held && x.mark !== 'open';
					})
					.map((x) => `${x.job}, ${columnWords(s)}`)
			)
		);
	});
	function change() {
		if (!picked) return;
		servicePanel.show({
			title: picked.job,
			subtitle: `${where(picked.date, picked.service)}, now ${picked.seats[0].name}`,
			body: changeBody
		});
	}

	// ---------- for somebody who does not lead the team ----------
	let offered = $state.raw<{ job: OpenJob; team: string; about: string } | null>(null);
	/** A gap they could take is offered; any other, or who is on, says who can change it. */
	function ask(e: MouseEvent, d: WeekDate, team: CardTeam, job: string, c: WeekCell, on = false) {
		const who = on ? `${namesInWords(c.on.map((s) => s.name))} on ` : '';
		const about = who + cellWords(job, c.service, d.date);
		const offer = on
			? undefined
			: weeks?.offers?.find(
					(o) => o.serviceId === c.service.rowId && c.open.some((s) => s.key === o.slot)
				);
		if (!offer)
			return writeToLeads({
				can: 'on',
				team: ledBy(team),
				about,
				from: e.currentTarget as HTMLElement
			});
		offered = { job: offer, team: ledBy(team), about };
		drew = true;
		servicePanel.show({ title: job, subtitle: where(d.date, c.service), body: takeBody });
	}
	const own = $derived(teams.find((t) => t.yours));

	// The songs, or the whole order. The usual order's songs are only gaps to fill, so it is just named.
	const items = (s: WeekService) =>
		every ? s.order.items : s.order.from === 'usual' ? [] : s.order.items.filter((i) => i.song);
	const days = $derived(
		(
			[
				['Standby', (d: WeekDate) => d.standby],
				['Learning', (d: WeekDate) => d.learning],
				['Away', (d: WeekDate) => d.away]
			] as const
		).filter(([, words]) => dates.some(words))
	);
</script>

{#snippet pickBody()}
	{#if pickSeats.length}
		<PickPeople seats={pickSeats} all={lead.part?.seats} {path} ondone={done} />
	{:else}
		<LeadWait reader={lead} />
	{/if}
{/snippet}
{#snippet changeBody()}
	{#if person}
		<PickPeople seats={[person]} {path} ondone={done} />
	{:else}
		<LeadWait reader={lead} />
	{/if}
{/snippet}
{#snippet personBody()}
	{#if picked && person}
		<PersonPanel
			seat={person}
			name={first(person.saidNo) || picked.seats[0].name}
			mark={picked.seats[0].mark}
			cant={!!person.saidNo}
			{reminded}
			{also}
			{path}
			profile={profiles && !person.band && person.person
				? `/my/team/people?who=${encodeURIComponent(person.person)}`
				: ''}
			onchange={change}
			ondone={done}
		/>
	{:else}
		<LeadWait reader={lead} />
	{/if}
{/snippet}

{#snippet takeBody()}
	{#if offered}<TakePlace {...offered} ondone={done} />{/if}
{/snippet}

{#snippet seatWords(s: PersonSeat, d: WeekDate)}
	<span class="who">{s.name}{s.you ? ' (you)' : ''}</span>
	{#if !d.past}
		<StatusChip
			state={s.mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
			label={s.mark === 'yes' ? 'Said yes' : 'Not answered yet'}
			variant="text"
			short="always"
		/>
	{/if}
{/snippet}

{#snippet names(d: WeekDate, job: string, c: WeekCell)}
	<span class="job">{job}</span>
	{#each c.on as s (s.key)}
		<span class="seat" class:you={s.you}>{@render seatWords(s, d)}</span>
	{/each}
{/snippet}

{#snippet placeCell(d: WeekDate, team: CardTeam, job: string, c: WeekCell)}
	{@const mayFill = leads(team, d)}
	{@const gap = c.open.length
		? d.past
			? 'Nobody'
			: neededWords(c.open.length)
		: mayFill && c.optional.length
			? 'Optional'
			: ''}
	<td
		colspan={c.span}
		class:first={c.service === d.services[0]}
		data-cell="{c.service.id}|{team}|{job}"
		tabindex="-1"
	>
		{#if c.on.length || gap}
			{#if mayFill}
				<span class="job">{job}</span>
				{#each c.on as s (s.key)}
					<button
						type="button"
						class="seat"
						class:you={s.you}
						aria-haspopup="dialog"
						onclick={() => show(d, team, job, c, s)}
					>
						{@render seatWords(s, d)}
						<span class="visually-hidden">, {cellWords(job, c.service, d.date)}</span>
					</button>
				{/each}
			{:else if d.past || !c.on.length}
				{@render names(d, job, c)}
			{:else if c.on.some((s) => s.you)}
				<!-- To read: one press for the whole place. Your own opens the day. -->
				<a class="whole" href={servicePath(d.date)}>
					{@render names(d, job, c)}
					<span class="visually-hidden">, {cellWords(job, c.service, d.date)}</span>
				</a>
			{:else}
				<button
					type="button"
					class="whole"
					aria-haspopup="dialog"
					onclick={(e) => ask(e, d, team, job, c, true)}
				>
					{@render names(d, job, c)}
					<span class="visually-hidden">, {cellWords(job, c.service, d.date)}</span>
				</button>
			{/if}
			{#if gap && !d.past}
				<button
					type="button"
					class="gap"
					class:maybe={!c.open.length}
					aria-haspopup="dialog"
					onclick={(e) => (mayFill ? show(d, team, job, c) : ask(e, d, team, job, c))}
				>
					{gap}<span class="visually-hidden">, {cellWords(job, c.service, d.date)}</span>
				</button>
			{:else if gap}
				<span class="gap maybe">{gap}</span>
			{/if}
		{/if}
	</td>
{/snippet}

{#snippet orderCell(d: WeekDate, s: WeekService)}
	{@const list = items(s)}
	<td class:first={s === d.services[0]}>
		{#if s.order.from === 'none'}
			<span class="soft">{ORDER_WORDS.none}</span>
		{:else}
			<a class="order" href={orderPath(d.date, serviceFromParam(s.service))}>
				{ORDER_WORDS[s.order.from]}<span class="visually-hidden">
					, {columnWords(s)}, {dayTitle(d.date)}
				</span>
			</a>
			{#if list.length}
				<ol class="items">
					{#each list as i, n (n)}
						<li class:song={i.song && every}>
							{i.title}{#if i.key}{' '}<span class="soft">({i.key})</span>{/if}
						</li>
					{/each}
				</ol>
			{:else if s.order.from !== 'usual'}
				<span class="soft">No songs yet</span>
			{/if}
		{/if}
	</td>
{/snippet}

{#snippet middle()}
	{#if phase === 'loading'}
		<Skeleton variant="rows" lines={10} label="Getting the dates" />
	{:else if phase === 'failed'}
		<p role="alert">The dates did not come. Check your connection, then try again.</p>
		<div><Button variant="secondary" onclick={open}>Try again</Button></div>
	{:else if !dates.length}
		<EmptyState title={past ? 'No earlier services' : 'No services coming up'} icon="calendar">
			{past
				? 'The Schedule starts with the Sundays it was given when the hub took it over.'
				: 'The hub adds the Sundays every Monday. Check back then.'}
		</EmptyState>
	{:else}
		<div class="grid">
			<div class="tools">
				<Button
					variant="secondary"
					size="sm"
					icon="arrow-left"
					aria-disabled={!weeks?.earlier || !!adding}
					onclick={() => more('earlier')}
				>
					Earlier dates
				</Button>
				<p class="range" aria-live="polite">{range}</p>
				<Button
					variant="secondary"
					size="sm"
					iconEnd="arrow-right"
					aria-disabled={!weeks?.later || !!adding}
					onclick={() => more('later')}
				>
					Later dates
				</Button>
				<label class="every"><input type="checkbox" bind:checked={every} /> Whole order</label>
				<StatusKey
					always
					items={[
						{ state: 'state-confirmed', label: 'Said yes' },
						{ state: 'state-not-yet', label: 'Not answered yet' }
					]}
				/>
			</div>
			{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
			<!-- A box that scrolls has to be reachable by keyboard. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="box"
				bind:this={box}
				role="region"
				aria-label="Services by date"
				aria-busy={!!adding}
				tabindex="0"
			>
				<table style:--n={services.length}>
					<thead>
						<tr class="days">
							<td class="corner"></td>
							{#each dates as d (d.date)}
								<th scope="colgroup" colspan={d.services.length} data-date={d.date} class="first">
									<a href={servicePath(d.date)}>{dayDateIn(d.date, today)}</a>
								</th>
							{/each}
						</tr>
						<tr>
							<td class="corner"></td>
							{#each services as { d, s } (s.id)}
								<th scope="col" class:first={s === d.services[0]}>
									<span class="svc">{s.title}</span>
									<span class="soft">{s.time}</span>
								</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						<tr>
							<th scope="row">Order</th>
							{#each services as { d, s } (s.id)}{@render orderCell(d, s)}{/each}
						</tr>
					</tbody>
					{#each teams as t (t.team)}
						<tbody>
							<tr class="team">
								<th scope="rowgroup">{t.label}</th>
								{#each dates as d (d.date)}
									{#each cellsOf(d, t.team) as c (c.service.id)}
										{@const n = filledWords(c)}
										<td colspan={c.span} class:first={c.service === d.services[0]}>
											{#if n}
												<span class="again">
													<strong>{t.label}</strong>
													<span>{dayDateIn(d.date, today)}</span>
													{#if c.span === 1}<span>{columnWords(c.service)}</span>{/if}
												</span>
												<span class="soft">{n}</span>
											{/if}
										</td>
									{/each}
								{/each}
							</tr>
							{#each t.jobs as job (job)}
								<tr class="places">
									<th scope="row">{job}</th>
									{#each dates as d (d.date)}
										{#each cellsOf(d, t.team, job) as c (c.service.id)}
											{@render placeCell(d, t.team, job, c)}
										{/each}
									{/each}
								</tr>
							{/each}
						</tbody>
					{/each}
					{#if days.length}
						<tbody>
							{#each days as [label, words] (label)}
								<tr>
									<th scope="row">{label}</th>
									{#each dates as d (d.date)}
										<td colspan={d.services.length} class="first">
											{#if words(d)}<span class="job">{label}</span>{words(d)}{/if}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					{/if}
				</table>
			</div>
			{#if own && !past}
				<WhoCan can="on" team={ledBy(own.team)} about="The schedule, {range}" />
			{/if}
		</div>
	{/if}
{/snippet}

<ServiceLayout view="middle" {middle} />

<style>
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
		min-width: 0;
		container-type: inline-size;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.range {
		margin: 0;
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.tools :global([aria-disabled='true']) {
		opacity: 0.5;
		cursor: default;
	}
	.every {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.every input {
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		accent-color: var(--btn);
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
	.box {
		position: relative;
		min-width: 0;
		max-height: calc(100dvh - var(--rail-h) - var(--s-6));
		overflow: auto;
		overscroll-behavior-x: contain;
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	table {
		--names: 8.5rem;
		--col: 10rem;
		width: max(100%, calc(var(--names) + var(--n) * var(--col)));
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.corner {
		width: var(--names);
	}
	th,
	td {
		padding: var(--s-1h) var(--s-2);
		border-bottom: 1px solid var(--ln);
		text-align: start;
		vertical-align: top;
		overflow-wrap: anywhere;
	}
	th {
		font-weight: var(--w-regular);
	}
	.first {
		border-inline-start: 1px solid var(--ln);
	}
	tbody:last-child tr:last-child > * {
		border-bottom: 0;
	}

	/* The two heading rows stay at the top of the box, and the job names at its left. */
	thead {
		position: sticky;
		inset-block-start: 0;
		z-index: var(--z-menu);
	}
	.corner,
	tbody th {
		position: sticky;
		inset-inline-start: 0;
		z-index: var(--z-sticky);
		background: var(--sf);
	}
	thead > tr > *,
	thead .corner,
	.team > *,
	tbody .team th {
		background: var(--sf2);
	}
	.days > * {
		border-bottom: 0;
	}
	.days a {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.svc {
		display: block;
	}
	.soft,
	.job {
		color: var(--ink2);
	}
	.team th {
		font-weight: var(--w-semi);
	}
	/* Level with the first name beside it. */
	.places th {
		padding-block-start: var(--s-3);
	}

	.order {
		display: inline-flex;
		align-items: center;
		min-height: 1.5rem;
		color: var(--acc);
	}
	.items {
		display: grid;
		gap: var(--s-1);
		margin: var(--s-1) 0 0;
		padding: 0;
		list-style: none;
	}
	.song,
	.you .who {
		font-weight: var(--w-semi);
	}

	.seat,
	.gap {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1);
		width: 100%;
		min-height: 2rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: start;
	}
	.who {
		min-width: 0;
	}
	.whole {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: center;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: start;
		text-decoration: none;
	}
	.whole:hover {
		background: var(--sf2);
	}
	button {
		border-radius: var(--r-sm);
		cursor: pointer;
	}
	button:hover {
		background: var(--sf2);
	}
	.gap {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	button.gap {
		justify-content: center;
		border: 1px dashed currentColor;
	}
	.gap.maybe {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.box:focus-visible,
	td:focus-visible,
	button:focus-visible,
	a:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
		border-radius: var(--r-sm);
	}
	.job,
	.again {
		display: none;
	}
	@media (pointer: coarse) {
		button,
		.whole,
		.order,
		.days a {
			min-height: var(--tap);
		}
	}

	/* A phone: no column of names. Each place says its job, each team says its name and date again,
	   and a Sunday's two services share the width. The box is as tall as it needs to be, so the page
	   scrolls down as any other and only the box goes sideways. */
	@container (max-width: 40rem) {
		.box {
			max-height: none;
			scroll-snap-type: x proximity;
		}
		table {
			--col: max(50cqi, 9rem);
			width: calc(var(--n) * var(--col));
		}
		thead {
			position: static;
		}
		.corner,
		tbody th {
			display: none;
		}
		.corner + .first,
		tbody th + .first {
			border-inline-start: 0;
		}
		.days th {
			scroll-snap-align: start;
		}
		.job {
			display: block;
			font-size: var(--t-xs);
		}
		.again {
			display: grid;
		}
		.again span {
			color: var(--ink2);
		}
		.range {
			order: -1;
			flex-basis: 100%;
		}
	}
</style>
