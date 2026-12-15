<script lang="ts">
	// The People tab (docs/SERVICE-PAGE-PLAN.md section 2 "People"). The services stack in time
	// order under plain headings, never one card around the lot. A service that is full and where
	// everyone said yes folds to one line (unless it holds your own team's work today). On a phone
	// your teams are open and the others are one row each that opens in place; from 1024px the team
	// columns sit side by side, all open, and a long one stops at six rows with "2 more". Colour is
	// always beside a word: said yes, not answered yet, needed. Read only in this slice.
	import { onMount } from 'svelte';
	import { StatusChip, StatusKey } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
	import {
		foldedWords,
		neededWords,
		ofWords,
		placesWords,
		type PeoplePart,
		type ServiceBlock,
		type TeamCard
	} from '#lib/service-page.js';

	let { people, empty }: { people: PeoplePart; empty: boolean } = $props();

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
</script>

<div class="people">
	{#if empty}
		<p class="none">No service on this date.</p>
	{:else}
		<StatusKey
			items={[
				{ state: 'state-confirmed', label: 'Said yes' },
				{ state: 'state-not-yet', label: 'Not answered yet' },
				{ state: 'state-needed', label: 'Needed' }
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
					<div class="cards" in:expand>
						{#each b.cards as c (c.team)}
							{@const shut = !open(b, c)}
							<div class="team" class:shut>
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
									{#if openCount(c)}<span class="need">{neededWords(openCount(c))}</span>{/if}
									<span class="chev" class:down={!shut}><Icon name="chevron" size={16} /></span>
								</button>
								<div class="fold" id="seats-{b.id}-{c.team}" inert={shut && !wide}>
									<div class="fold-in">
										<ul class="seats">
											{#each seatsShown(b, c) as s (s.key)}
												<li
													class="seat"
													class:you={s.you}
													style:--tone={s.tone ? `var(--${s.tone})` : undefined}
												>
													<span class="job">{s.job}</span>
													{#if s.mark === 'open'}
														<span class="who"></span>
														<StatusChip
															state="state-needed"
															label={s.optional ? 'Optional' : 'Needed'}
															variant="text"
															short
														/>
													{:else}
														<span class="who">
															{s.name}{#if s.you}<em> (you)</em>{/if}
														</span>
														<StatusChip
															state={s.mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
															label={s.mark === 'yes' ? 'Said yes' : 'Not answered yet'}
															variant="text"
															short
														/>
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
							{#if r.open}<span class="need">{neededWords(r.open)}</span>{/if}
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
	.fold-line,
	.team-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-table);
		padding: var(--s-2) 0;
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
		gap: 0;
	}
	.team + .team {
		border-top: 1px solid var(--ln);
	}
	.team-head .label {
		flex: 1;
		min-width: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.yours {
		margin-inline-start: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	.of {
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
		display: grid;
		grid-template-columns: minmax(6.25rem, 0.8fr) minmax(0, 1.4fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
		box-shadow: inset 3px 0 0 var(--tone, transparent);
	}
	.crew li {
		grid-template-columns: minmax(5.5rem, 0.8fr) 1.4fr auto;
	}
	.job {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.who {
		font-weight: var(--w-semi);
		font-size: var(--t-base);
		min-width: 0;
		overflow-wrap: break-word;
	}
	.who em {
		white-space: nowrap;
		font-style: normal;
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	.seat.you {
		background: var(--accbg);
	}
	.more {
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
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-6);
		}
		.team + .team {
			border-top: 0;
		}
		.team-head {
			cursor: default;
			pointer-events: none;
			border-bottom: 1px solid var(--ln);
		}
		.team-head .chev {
			display: none;
		}
		.seat:first-child {
			border-top: 0;
		}
		/* Narrow cards: the answer sits under the name, so Large text never squeezes a name. */
		.seat,
		.crew li {
			grid-template-columns: minmax(5rem, 0.8fr) minmax(0, 1.2fr);
			row-gap: 0;
		}
		.seat > :last-child,
		.crew li > :last-child {
			grid-column: 2;
		}
		.seat > .job,
		.crew li > .job {
			grid-row: span 2;
		}
	}
	@media (min-width: 1280px) {
		.cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fold,
		.chev {
			transition: none;
		}
	}
</style>
