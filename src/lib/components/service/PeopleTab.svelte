<script lang="ts">
	// The People tab (docs/SERVICE-PAGE-PLAN.md section 2 "People"). The services stack in time
	// order under plain headings, never one card around the lot. A service that is full and where
	// everyone said yes folds to one line (unless it holds your own team's work today). On a phone
	// your teams are open and the others are one row each that opens in place; from 1024px the team
	// columns sit side by side, all open, and a long one stops at six rows with "2 more". Colour is
	// always beside a word: said yes, not answered yet, needed. Read only in this slice.
	import { onMount } from 'svelte';
	import { Button, Menu, StatusChip, StatusKey } from '#lib/components/ui/index.js';
	import { contextMenu, type CtxSpec } from '#lib/components/ui/context-menu.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
	import {
		foldedWords,
		teamLabel,
		neededWords,
		ofWords,
		tallyWords,
		placesWords,
		type PeoplePart,
		type ServiceBlock,
		type TeamCard
	} from '#lib/service-page.js';
	import {
		bannerWords,
		messageWords,
		nudgeWords,
		suggestWords,
		type LeadPart,
		type LeadSeat,
		type PutOn,
		type SuggestRow
	} from '#lib/service-lead.js';
	import { dayTitle, type PageTeam } from '#lib/service-page.js';
	import { toast } from '#lib/toast.svelte.js';
	import LeadFill from './LeadFill.svelte';
	import LeadSuggest from './LeadSuggest.svelte';
	import { postLead } from './lead-post.js';

	let {
		people,
		empty,
		lead = null,
		date = ''
	}: {
		people: PeoplePart;
		empty: boolean;
		/** The streamed leader part: null for anyone who leads nothing here. */
		lead?: Promise<LeadPart | null> | null;
		date?: string;
	} = $props();

	// The leader part lands after the page: until then (and for everyone else) the tab is read only.
	let leadData = $state<LeadPart | null>(null);
	$effect(() => {
		const p = lead;
		leadData = null;
		p?.then((v) => {
			if (lead === p) leadData = v;
		}).catch(() => {});
	});

	const ROWS_SHOWN = 6;
	let wide = $state(false);
	onMount(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const sync = () => (wide = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	let opened = $state<Record<string, boolean>>({});
	let unfolded = $state<Record<string, boolean>>({});
	let all = $state<Record<string, boolean>>({});
	const cardKey = (b: ServiceBlock, c: TeamCard) => `${b.id}|${c.team}`;
	const isOpen = (b: ServiceBlock, c: TeamCard) => opened[cardKey(b, c)] ?? c.yours;
	const open = (b: ServiceBlock, c: TeamCard) => wide || isOpen(b, c);
	const seatsShown = (b: ServiceBlock, c: TeamCard) =>
		wide && !all[cardKey(b, c)] ? c.seats.slice(0, ROWS_SHOWN) : c.seats;
	const openCount = (c: TeamCard) => c.seats.filter((s) => s.mark === 'open' && !s.optional).length;

	// ---------- the leader's side (slice 6): Fill, the team menu, suggestions, Undo ----------
	const SETUP: Record<PageTeam, string> = {
		av: '/admin/schedule',
		creative: '/admin/creative/schedule',
		band: '/admin/worship/band'
	};
	const seatOf = (b: ServiceBlock, s: { key: string }) =>
		leadData?.seats[`${b.rowId}|${s.key}`] ?? null;
	const cardOf = (b: ServiceBlock, c: TeamCard) => leadData?.cards[`${b.rowId}|${c.team}`] ?? null;
	const where = (b: ServiceBlock) => `${b.title}${b.time ? `, ${b.time}` : ''}`;

	let fillOpen = $state(false);
	let fillSeat = $state<LeadSeat | null>(null);
	let fillTitle = $state('');
	let fillWho = $state('');
	function fill(b: ServiceBlock, s: { key: string; job: string; name: string }) {
		const seat = seatOf(b, s);
		if (!seat) return;
		fillSeat = seat;
		fillTitle = `${s.job}, ${where(b)}`;
		fillWho = s.name;
		fillOpen = true;
	}

	let sugOpen = $state(false);
	let sugTeam = $state<PageTeam>('av');
	let sugTitle = $state('');
	let sugRows = $state<SuggestRow[]>([]);
	function suggest(b: ServiceBlock, c: TeamCard, team: PageTeam) {
		sugRows = c.seats.flatMap((s) => {
			const seat = s.mark === 'open' ? seatOf(b, s) : null;
			return seat?.pick ? [{ seat, words: `${s.job}, ${b.title}` }] : [];
		});
		sugTeam = team;
		sugTitle = `Suggest people, ${c.label}`;
		sugOpen = true;
	}

	/** The banner after a suggestion: it stays until you leave the page, with Undo. */
	let banner = $state<{ message: string; done: PutOn[]; team: PageTeam; label: string } | null>(
		null
	);
	function put(done: PutOn[], team: PageTeam, label: string) {
		banner = done.length ? { message: bannerWords(done.length, label), done, team, label } : null;
	}
	async function undo() {
		if (!banner) return;
		const r = await postLead('undoSuggest', {
			team: banner.team,
			done: JSON.stringify(banner.done)
		});
		if (r.ok) banner = null;
		else {
			toast.show({ message: r.message, tone: 'error' });
			// A newer change stopped it: what is left is not ours to put back.
			banner = null;
		}
	}

	async function nudge(b: ServiceBlock, c: TeamCard) {
		const r = await postLead('nudge', { id: b.rowId, team: c.team });
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
	}
	async function message(b: ServiceBlock, c: TeamCard) {
		const card = cardOf(b, c);
		const r = await postLead('message', {
			team: c.team,
			words: messageWords({ team: c.label, day: dayTitle(date), names: card?.names ?? [] })
		});
		if (!r.ok) toast.show({ message: r.message, tone: 'error' });
	}

	/** The team menu, as the Menu's list and, the same items, the right-click menu. */
	function teamItems(b: ServiceBlock, c: TeamCard) {
		const card = cardOf(b, c);
		if (!card) return [];
		return [
			{
				label: nudgeWords(card.unanswered),
				meta: card.nudgedAt ? `Asked ${card.nudgedAt}` : undefined,
				show: card.unanswered > 0,
				onselect: () => nudge(b, c)
			},
			{ label: `Message ${c.label}`, show: !!card.room, onselect: () => message(b, c) },
			{
				label: suggestWords(openCount(c)),
				show: card.suggestions > 0,
				onselect: () => suggest(b, c, card.team)
			},
			{ label: `Open the ${c.label} schedule`, show: true, href: SETUP[card.team] }
		].filter((i) => i.show);
	}
	function teamSpec(b: ServiceBlock, c: TeamCard): CtxSpec | null {
		const items = teamItems(b, c);
		return items.length
			? {
					label: c.label,
					groups: [items.map(({ label, onselect, href }) => ({ label, onselect, href }))]
				}
			: null;
	}
</script>

<div class="people">
	{#if banner}
		<div class="banner" role="status">
			<span>{banner.message}</span>
			<Button variant="secondary" size="sm" onclick={undo}>Undo</Button>
		</div>
	{/if}
	{#if empty}
		<p class="none">No service on this date.</p>
	{:else}
		<StatusKey
			always
			items={[
				{ state: 'state-confirmed', label: 'Said yes' },
				{ state: 'state-not-yet', label: 'Not answered yet' }
			]}
		/>
		{#each people.services as b (b.id)}
			<section class="svc" aria-labelledby="svc-{b.id}">
				<header class="svc-head">
					<h2 id="svc-{b.id}">{b.title}{b.time ? `, ${b.time}` : ''}</h2>
					{#if b.room}<span class="room">{b.room}</span>{/if}
					<span class="count">{placesWords(b.filled, b.total)}</span>
				</header>
				{#if b.folded && !unfolded[b.id]}
					<button
						type="button"
						class="fold-line"
						aria-expanded="false"
						onclick={() => (unfolded[b.id] = true)}
					>
						<span class="fold-words">{foldedWords(b)}</span>
						<span class="fold-yes">Everyone said yes</span>
						<span class="chev"><Icon name="chevron" size={16} /></span>
					</button>
				{:else}
					<div class="cards" style:--n={b.cards.length} in:expand>
						{#each b.cards as c (c.team)}
							{@const shut = !open(b, c)}
							{@const items = teamItems(b, c)}
							<div class="team" class:shut use:contextMenu={() => teamSpec(b, c)}>
								<div class="team-bar">
									<button
										type="button"
										class="team-head"
										aria-expanded={!shut}
										aria-controls="seats-{b.id}-{c.team}"
										tabindex={wide ? -1 : 0}
										onclick={() => (opened[cardKey(b, c)] = !isOpen(b, c))}
									>
										<span class="label">
											{c.label}
											{#if c.yours}<span class="yours">your team</span>{/if}
										</span>
										<span class="of">{ofWords(c.filled, c.total)}</span>
										{#if c.filled}<span class="tally">{tallyWords(c.yes, c.filled)}</span>{/if}
										{#if openCount(c) && shut}<span class="need">
												{neededWords(openCount(c))}
											</span>{/if}
										<span class="chev" class:down={!shut}><Icon name="chevron" size={16} /></span>
									</button>
									{#if items.length}
										<Menu icon="more" label={`${c.label} options`} {items} />
									{/if}
								</div>
								<div class="fold" id="seats-{b.id}-{c.team}" inert={shut && !wide}>
									<div class="fold-in">
										<ul class="seats">
											{#each seatsShown(b, c) as s (s.key)}
												{@const ls = seatOf(b, s)}
												<li
													class="seat"
													class:you={s.you}
													style:--tone={s.tone ? `var(--${s.tone})` : undefined}
												>
													<span class="job">{s.job}</span>
													{#if s.mark === 'open'}
														<span class="who"></span>
														<span class="end">
															<span class="pill">{s.optional ? 'Optional' : neededWords(1)}</span>
															{#if ls}
																<Button variant="secondary" size="sm" onclick={() => fill(b, s)}>
																	Fill
																</Button>
															{/if}
														</span>
													{:else}
														<span class="who">
															{s.name}{#if s.you}{' '}<em>(you)</em>{/if}
														</span>
														<span class="end">
															<StatusChip
																state={s.mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
																label={s.mark === 'yes' ? 'Said yes' : 'Not answered yet'}
																variant="text"
																short="always"
															/>
															{#if ls}
																<Menu
																	icon="more"
																	label={`${s.job}: change or leave open`}
																	items={[
																		{ label: 'Change', onselect: () => fill(b, s) },
																		{
																			label: 'Leave open',
																			danger: true,
																			onselect: () => fill(b, s)
																		}
																	]}
																/>
															{/if}
														</span>
													{/if}
												</li>
											{/each}
										</ul>
										{#if wide && c.seats.length > ROWS_SHOWN && !all[cardKey(b, c)]}
											<button
												type="button"
												class="more"
												onclick={() => (all[cardKey(b, c)] = true)}
											>
												{c.seats.length - ROWS_SHOWN} more
											</button>
										{/if}
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</section>
		{:else}
			<p class="none">Nobody is on this date yet.</p>
		{/each}

		{#each people.events as e (e.id)}
			<section class="svc" aria-labelledby="ev-{e.id}">
				<header class="svc-head">
					<h2 id="ev-{e.id}">{e.title}, {e.time}</h2>
					{#if e.place}<span class="room">{e.place}</span>{/if}
				</header>
				<ul class="crew">
					{#each e.crew as r, n (n)}
						<li>
							<span class="job">{r.job}</span>
							<span class="who">{r.names.join(', ')}</span>
							{#if r.open}<span class="pill">{neededWords(r.open)}</span>{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}

		{#if people.standby || people.learning || people.away}
			<ul class="notes">
				{#if people.standby}<li>Standby: {people.standby}</li>{/if}
				{#if people.learning}<li>Learning: {people.learning}</li>{/if}
				{#if people.away && people.away.count}
					<li>Away: {people.away.names.join(', ')}</li>
				{/if}
			</ul>
		{/if}
	{/if}
</div>

<LeadFill bind:open={fillOpen} seat={fillSeat} title={fillTitle} who={fillWho} />
<LeadSuggest
	bind:open={sugOpen}
	team={sugTeam}
	title={sugTitle}
	rows={sugRows}
	onput={(done, message) => put(done, sugTeam, teamLabel(sugTeam))}
/>

<style>
	.people {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.svc {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.svc-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.svc-head h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.room {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.count {
		margin-inline-start: auto;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.team {
		min-width: 0;
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.team-bar {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		padding-inline-end: var(--s-2);
	}
	.team-bar .team-head {
		flex: 1;
		min-width: 0;
	}
	.end {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-2);
	}
	.pill {
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-pill);
		background: var(--warnbg);
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--accbg);
		font-size: var(--t-sm);
	}
	.fold-line,
	.team-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-table);
		padding: var(--s-2) var(--s-3);
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.fold-line:focus-visible,
	.team-head:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
		border-radius: var(--r-xs);
	}
	.fold-words {
		flex: 1;
		min-width: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.fold-yes {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ok);
	}
	.chev {
		display: inline-grid;
		color: var(--ink3);
		transition: transform var(--dur-move);
	}
	.chev.down {
		transform: rotate(90deg);
	}
	.cards {
		display: grid;
		gap: var(--s-3);
	}
	.fold-line {
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.team-head .label {
		flex: 1;
		min-width: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.yours {
		display: block;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	.of {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tally {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.need {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.fold {
		display: grid;
		grid-template-rows: 1fr;
		transition: grid-template-rows var(--dur-move);
	}
	.fold-in {
		min-height: 0;
		overflow: hidden;
	}
	.seats,
	.crew {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.seat,
	.crew li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
		box-shadow: inset 3px 0 0 var(--tone, transparent);
	}
	.job {
		flex: 1 1 6rem;
		min-width: 0;
		font-size: var(--t-base);
		overflow-wrap: break-word;
	}
	.who {
		flex: 0 1 auto;
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-base);
		text-align: end;
		overflow-wrap: anywhere;
	}
	.who em {
		white-space: nowrap;
		font-style: normal;
		color: var(--ink2);
	}
	.crew {
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.seat.you {
		background: var(--accbg);
	}
	.seat.you .who {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.seat:first-child,
	.crew li:first-child {
		border-top: 0;
	}
	.more {
		display: block;
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border: 0;
		border-top: 1px solid var(--ln);
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-align: start;
		cursor: pointer;
		width: 100%;
	}
	.notes {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}

	/* Phones and tablets: a team that is not yours is one row that opens in place. */
	@media (max-width: 1023.98px) {
		.team.shut .fold {
			grid-template-rows: 0fr;
		}
		.team.shut .fold-in {
			visibility: hidden;
		}
	}
	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: repeat(min(var(--n, 2), 2), minmax(0, 1fr));
			gap: var(--s-4);
			align-items: start;
		}
		.team-head {
			cursor: default;
			pointer-events: none;
		}
		.team-head .chev {
			display: none;
		}
	}
	@media (min-width: 1280px) {
		.cards {
			grid-template-columns: repeat(min(var(--n, 3), 3), minmax(0, 1fr));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fold,
		.chev {
			transition: none;
		}
	}
</style>
