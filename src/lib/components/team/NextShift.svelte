<script lang="ts">
	// The lead of My Sundays: the next shift as one card. When, arrive by, the job (a link to what
	// it involves), the answer ("I'll be there" or "Change answer", and "I can't make it", in
	// the same two-button row in every state), what is waiting for you (cover asks), who is
	// beside you, the week's note and the ways into the day (tiles; the checklist count is in its
	// tile). Layers so nothing blends into the wash: DESIGN.md "/my" next-shift card. The
	// ways are there all week and after today's services end, when they point at the next Sunday.
	// The answer is shared with the rows of "Your next Sundays" (`Answers`).
	import { serviceName, jobName } from '#lib/catalog.js';
	import { tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Avatar,
		Button,
		Card,
		JobCell,
		StatusChip,
		StatusLamp,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { rise, vtName } from '#lib/motion.js';
	import type { LampState } from '#lib/service-status.js';
	import { longDate, withAmPm } from '#lib/team.js';
	// A time stays whole ("11:00 am" never splits across lines).
	const nbTime = (t: string) => withAmPm(t).replace(/ /g, ' ');
	import type { WeekPhase } from '#lib/arrival.js';
	import type { HereState } from '#lib/arrivals.js';
	import type { MyJob, ReadyCard, SundayCard } from '#lib/server/team-sundays.js';
	import type { Answers } from './answers.svelte.js';
	import { slotTeam } from '#lib/rota-teams.js';
	import HereButton from './HereButton.svelte';
	import TicketLinks from './TicketLinks.svelte';
	import WeekNote from './WeekNote.svelte';

	let {
		next,
		answers,
		thanks = false,
		daysTo,
		arrive,
		lamp = null,
		started = false,
		live = false,
		ready,
		phase,
		orderIn,
		beside,
		waiting = 0,
		problem = '',
		here = null,
		crew = '',
		oncant
	}: {
		next: SundayCard;
		answers: Answers;
		/** Your services are over: a calm thanks above the NEXT Sunday. */
		thanks?: boolean;
		daysTo: number | null;
		/** "8:15 am", or null on a special service. */
		arrive: string | null;
		/** Today's service state, on a day you serve. */
		lamp?: { state: LampState; text: string } | null;
		/** A service with no lamp (a special one) has begun: a calm word, never red. */
		started?: boolean;
		/** Your service is on air: the checklist replaces the answer. */
		live?: boolean;
		ready: ReadyCard | null;
		phase: WeekPhase;
		orderIn: boolean;
		beside: { name: string; role: string }[];
		/** Cover asks waiting for an answer from you. */
		waiting?: number;
		/** A refused answer, in words, under the buttons. */
		problem?: string;
		/** "I'm here" (only on the service day, only with ARRIVALS on): null draws nothing. */
		here?: HereState | null;
		/** This Sunday's crew room (team chat on, the room open), '' for none. */
		crew?: string;
		oncant: (c: SundayCard) => void;
	} = $props();

	// A Photo or Video only Sunday has no booth checklist or order of service: the Sunday brief.
	const booth = $derived(next.jobs.some((j) => slotTeam(j.slot) === 'av'));
	const checklistHref = $derived(`/my/checklist?id=${encodeURIComponent(next.id)}`);
	const yes = $derived(answers.isYes(next.id, next.confirmed));
	// The checklist count lives in its tile ("3 of 11 done"), with the week's meter from Thursday:
	// no percent bar here as well (it was three checklist readouts in one card).
	const whenWords = $derived(
		daysTo !== null && daysTo > 1 ? `In ${daysTo} days` : daysTo === 0 ? 'Today' : 'Tomorrow'
	);
	const jobLine = (j: MyJob) =>
		`${serviceName(j.service, next.special ? undefined : next.date)}${j.time ? ` ${nbTime(j.time)}` : ''}${j.also ? ` and ${nbTime(j.also)}` : ''}, ${j.room}`;

	// The answer swaps one button for another, so focus would fall to the top of the page: it
	// moves to the replacement, and the toast's live region says what happened. Only when focus
	// was on the answer (or already lost).
	let sayEl = $state<HTMLElement>();
	let keepFocus = false;
	async function refocus() {
		if (!keepFocus) return;
		await tick();
		const a = document.activeElement;
		const lost = !a || a === document.body || a === sayEl || !!a.closest('.toast');
		if (!lost) return;
		sayEl?.querySelector<HTMLElement>('form button[type="submit"]')?.focus();
	}
	// The palette's "Confirm my next Sunday" lands on /my#answer: focus the answer itself.
	afterNavigate(({ to }) => {
		if (to?.url.hash !== '#answer') return;
		keepFocus = true;
		void refocus().then(() => (keepFocus = false));
	});
	const hooks = {
		before: (f: HTMLFormElement) => (keepFocus = f.contains(document.activeElement)),
		flipped: () => void refocus(),
		undone: async () => {
			keepFocus =
				!!sayEl?.contains(document.activeElement) || !!document.activeElement?.closest('.toast');
			await refocus();
		}
	};
</script>

<Card tone="sky" elevation="lifted" wash={next.jobs[0]?.tone} pad="lg" label="Your next Sunday">
	<div class="ticket" style:view-transition-name={vtName('sunday', next.date)}>
		{#if thanks}
			<p class="thanks" role="status">
				<Icon name="heart" size={20} />Thanks for serving today. Here is your next Sunday.
			</p>
		{/if}
		<div class="head">
			<h2 class="date">{longDate(next.date)}</h2>
			<p class="when">
				<span class="chip">{whenWords}</span>
				<!-- No arrival time on a special service: its note shares the line under the date. -->
				{#if !arrive && next.note}<span class="note">{next.note}</span>{/if}
			</p>
		</div>
		{#if lamp}
			<p class="lamp" role="status">
				<StatusLamp state={lamp.state} />
				<span>{lamp.text}</span>
			</p>
		{:else if started}
			<p class="lamp" role="status" in:rise={{ duration: 160 }}>
				<StatusChip state="state-started" />
			</p>
		{/if}

		<!-- The pass: when and what, on a solid panel so it reads apart from the card's wash. -->
		<dl class="facts" class:solo={!arrive} data-tour="ticket-when">
			{#if arrive}
				<div class="fact arrive">
					<dt>Arrive by</dt>
					<dd class="big">{arrive}</dd>
				</div>
			{/if}
			<div class="fact">
				<dt class="job-dt">Your job</dt>
				<dd>
					<ul class="jobs">
						{#each next.jobs as j (j.slot)}
							<li style:--jb="var(--{j.tone}bg)" style:--jc="var(--{j.tone})">
								<a class="job" href="/my/learn/paths?job={j.tone}">
									<span class="job-text">
										<JobCell job={j.tone} name={j.role} />
										<span class="sub">{jobLine(j)}</span>
									</span>
									<span class="more">
										<span class="more-words">What this job involves</span><Icon
											name="chevron"
											size={18}
										/>
									</span>
								</a>
							</li>
						{/each}
					</ul>
				</dd>
			</div>
		</dl>

		<!-- Same two-button row in every state, so nothing moves when the answer flips. -->
		<div class="say" id="answer" data-tour="answer" bind:this={sayEl}>
			{#if yes && !live}
				<!-- After a yes: the state, who sees it, and the calendar offered right then. -->
				<div class="said" in:rise={{ duration: 140 }}>
					<StatusMark>You've said you'll be there</StatusMark>
					<p class="seen">
						The leaders can see this. Nothing is sent.
						<a href="/my/calendar.ics?id={encodeURIComponent(next.id)}" download>Add to calendar</a>
					</p>
				</div>
			{:else if next.lapsed && !live}
				<!-- A stored yes that stopped counting (their jobs changed): said, never a silent "Not yet". -->
				<p class="said">
					<StatusChip state="state-not-yet" label="Your jobs changed. Say it again?" />
				</p>
			{/if}
			<div class="two">
				{#if live}
					{#if booth}
						<Button href={checklistHref} icon="check" full>Open the checklist</Button>
					{:else}
						<Button href="/my/schedule/{next.date.slice(0, 10)}?tab=files" icon="check" full>
							Open the service page
						</Button>
					{/if}
					<Button variant="secondary" href="/my/help" full>Something's wrong?</Button>
				{:else}
					{#if yes}
						<form
							method="POST"
							action="?/unconfirm"
							use:busyEnhance={answers.enhance(next.id, next.date, false, hooks)}
						>
							<input type="hidden" name="id" value={next.id} />
							<Button variant="secondary" type="submit" full>Change answer</Button>
						</form>
					{:else}
						<form
							method="POST"
							action="?/confirm"
							use:busyEnhance={answers.enhance(next.id, next.date, true, hooks)}
						>
							<input type="hidden" name="id" value={next.id} />
							<Button type="submit" icon="check" full>I'll be there</Button>
						</form>
					{/if}
					<Button
						variant="secondary"
						full
						href="/my/cant-make-it?id={encodeURIComponent(next.id)}"
						onclick={(e: MouseEvent) => {
							if (e.metaKey || e.ctrlKey || e.shiftKey) return;
							e.preventDefault();
							oncant(next);
						}}
					>
						I can't make it
					</Button>
				{/if}
			</div>
		</div>
		<HereButton {here} />
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

		{#if waiting > 0}
			<a class="waiting" href="#requests">
				<Icon name="bell" size={18} />
				{waiting === 1 ? '1 cover request is' : `${waiting} cover requests are`} waiting for you
				<Icon name="chevron" size={16} />
			</a>
		{/if}

		{#if beside.length}
			<dl class="fact">
				<dt>Beside you</dt>
				<dd>
					<ul class="people">
						{#each beside as m, i (m.role + i)}
							<li>
								<Avatar name={m.name} size={40} />
								<a href="/my/team/people?who={encodeURIComponent(m.name)}">{m.name}</a>
								<span class="sub">{jobName(m.role)}</span>
							</li>
						{/each}
					</ul>
				</dd>
			</dl>
		{/if}
		{#if booth}<WeekNote {phase} jobs={next.jobs} {orderIn} {ready} {arrive} />{/if}
		{#if (arrive && next.note) || next.learning}
			<div class="notes">
				{#if arrive && next.note}<p class="sub">{next.note}</p>{/if}
				{#if next.learning}<p class="sub">Someone is learning alongside you this week.</p>{/if}
			</div>
		{/if}
		<TicketLinks
			date={next.date}
			swap={next.jobs.length ? `/my/swap?id=${encodeURIComponent(next.id)}` : ''}
			brief={!booth}
			checklist={booth
				? {
						href: checklistHref,
						done: ready?.checklistDone ?? 0,
						steps: ready?.checklistSteps ?? 0
					}
				: null}
			{crew}
		/>
	</div>
</Card>

<style>
	/* The card lays out by its own width (it sits in a 7-of-12 column on a wide screen), not
	   the window's: a container query, so a narrow column gets the phone layout. */
	.ticket {
		container: ticket / inline-size;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		/* Sized to its content (polish 2026-12-05): the quick links follow the answer buttons,
		   never pushed to the foot of a stretched card with an empty band above them. */
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	.date,
	.big {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
	}
	.big {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* "In 3 days" as a quiet chip beside the date, not loose grey words. */
	.chip {
		display: inline-flex;
		align-items: center;
		min-height: 28px;
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.sub {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.lamp,
	.thanks {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
		margin: 0;
		font-weight: var(--w-semi);
	}
	.thanks {
		color: var(--ink2);
	}
	/* The pass: rows on the card itself between two hairlines (one surface, 2026-12-03 layout
	   pass), arrive by and the job side by side from 600px of card. */
	.facts {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding-block: var(--s-4);
		border-block: var(--ring-w-1) solid var(--ln);
	}
	.fact dt {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.fact dd {
		margin: var(--s-1) 0 0;
	}
	.jobs,
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	/* The job is a link: what the job involves, a tap away. A plain row: the job's colour lives in
	   its chip, the chevron says it opens. */
	.job {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 48px;
		border-radius: var(--r-sm);
		color: inherit;
		text-decoration: none;
		transition:
			box-shadow var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.job:active {
		transform: scale(0.99);
	}
	.job-text {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-3);
		flex: 1 1 auto;
		min-width: 0;
	}
	/* The job's words sit beside its name, not a fixed 10em away. */
	.job :global(.jc) {
		inline-size: auto;
	}
	.job :global(.nm) {
		overflow-wrap: normal;
	}
	.job-text .sub {
		color: var(--ink2);
		min-width: 0;
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		flex: none;
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.more :global(svg) {
		box-sizing: content-box;
		padding: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		transition: transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.job:hover .more-words {
			text-decoration: underline;
		}
		.job:hover .more :global(svg) {
			transform: translateX(2px);
		}
	}
	.job:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.say {
		display: grid;
		gap: var(--s-3);
	}
	.said {
		display: grid;
		gap: var(--s-1);
		margin: 0;
	}
	.seen {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.seen a {
		display: inline-block;
		margin-inline-start: var(--s-1);
		padding-block: var(--s-1);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.two {
		display: grid;
		/* Two equal buttons side by side while each holds its words on one line (a 375px phone
		   does), stacked below that (320px) and always in Large text. */
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.75rem), 1fr));
		gap: var(--s-3);
	}
	:global(html[data-text='large']) .two {
		grid-template-columns: minmax(0, 1fr);
	}
	/* The forms are only wrappers: their button is the grid cell. */
	.two > :global(form) {
		display: contents;
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.waiting {
		align-self: start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.waiting:hover {
		text-decoration: underline;
	}
	.notes {
		display: grid;
		gap: var(--s-1);
	}
	.people li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.people a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
	}
	@container ticket (min-width: 600px) {
		.facts {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: start;
			gap: var(--s-5);
		}
		.arrive {
			align-self: stretch;
			padding-inline-end: var(--s-5);
			border-inline-end: var(--ring-w-1) solid var(--ln);
		}
		/* No arrival time: the job strip is the whole row. */
		.facts.solo {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	/* Phone or a narrow column: date, job, the answer and the ways in about the first screen. The
	   job's words ("What this job involves") stay for screen readers and show from 600px of card. */
	@container ticket (max-width: 599.98px) {
		.date {
			font-size: var(--t-xl);
		}
		.facts {
			padding-block: var(--s-3);
			gap: var(--s-3);
		}
		.job-dt,
		.more-words {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.fact dd {
			margin: 0;
		}
		/* "Arrive by 7:00 pm" on one line. */
		.arrive {
			display: flex;
			align-items: baseline;
			flex-wrap: wrap;
			gap: 0 var(--s-3);
			padding-block-end: var(--s-3);
			border-block-end: var(--ring-w-1) solid var(--ln);
		}
		.big {
			font-size: var(--t-xl);
		}
	}
</style>
