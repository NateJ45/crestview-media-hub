<script lang="ts">
	// The lead of My Sundays: the next shift as one card. When, arrive by, the job (a link to what
	// it involves), the answer ("I'll be there" or "Change answer", and "I can't make it", in
	// the same two-button row in every state), how ready you are (checklist) and what is waiting
	// for you (cover asks), who is beside you, the week's note and the ways into the day. The
	// ways are there all week and after today's services end, when they point at the next Sunday.
	// The answer is shared with the rows of "Your next Sundays" (`Answers`).
	import { tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Avatar,
		Button,
		Card,
		JobCell,
		ProgressBar,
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
		live = false,
		ready,
		phase,
		orderIn,
		beside,
		waiting = 0,
		problem = '',
		here = null,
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
		oncant: (c: SundayCard) => void;
	} = $props();

	const checklistHref = $derived(`/my/checklist?id=${encodeURIComponent(next.id)}`);
	const yes = $derived(answers.isYes(next.id, next.confirmed));
	const pct = $derived(
		ready && ready.checklistSteps > 0
			? Math.round((ready.checklistDone / ready.checklistSteps) * 100)
			: null
	);
	const jobLine = (j: MyJob) =>
		`${j.service}${j.time ? ` ${nbTime(j.time)}` : ''}${j.also ? ` and ${nbTime(j.also)}` : ''}, ${j.room}`;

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
				{#if daysTo !== null && daysTo > 1}In {daysTo} days{:else}{daysTo === 0
						? 'Today'
						: 'Tomorrow'}{/if}
				<!-- No arrival time on a special service: its note shares the line under the date. -->
				{#if !arrive && next.note}<span class="note">{next.note}</span>{/if}
			</p>
		</div>
		{#if lamp}
			<p class="lamp" role="status">
				<StatusLamp state={lamp.state} />
				<span>{lamp.text}</span>
			</p>
		{/if}

		<dl class="facts" data-tour="ticket-when">
			{#if arrive}
				<div class="fact">
					<dt>Arrive by</dt>
					<dd class="big">{arrive}</dd>
				</div>
			{/if}
			<div class="fact">
				<dt class="job-dt">Your job</dt>
				<dd>
					<ul class="jobs">
						{#each next.jobs as j (j.slot)}
							<li style:--jb="var(--{j.tone}bg)">
								<a class="job" href="/my/learn/paths?job={j.tone}">
									<JobCell job={j.tone} name={j.role} />
									<span class="sub">{jobLine(j)}</span>
									<span class="more">
										<span class="more-words">What this job involves</span><Icon
											name="chevron"
											size={16}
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
				<p class="said" in:rise={{ duration: 140 }}>
					<StatusMark>You've said you'll be there</StatusMark>
				</p>
			{/if}
			<div class="two">
				{#if live}
					<Button href={checklistHref} icon="check" full>Open the checklist</Button>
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

		{#if pct !== null || waiting > 0}
			<div class="ready">
				{#if ready && pct !== null}
					<div class="ready-bar">
						<ProgressBar
							label="Checklist, {pct}% ready"
							value={ready.checklistDone}
							max={ready.checklistSteps}
							unit="steps"
						/>
					</div>
				{/if}
				{#if waiting > 0}
					<a class="waiting" href="#requests">
						<Icon name="bell" size={18} />
						{waiting === 1 ? '1 cover request is' : `${waiting} cover requests are`} waiting for you
						<Icon name="chevron" size={16} />
					</a>
				{/if}
			</div>
		{/if}

		{#if beside.length}
			<dl class="fact">
				<dt>Beside you</dt>
				<dd>
					<ul class="people">
						{#each beside as m (m.role)}
							<li>
								<Avatar name={m.name} size={40} />
								<a href="/my/team?who={encodeURIComponent(m.name)}">{m.name}</a>
								<span class="sub">{m.role}</span>
							</li>
						{/each}
					</ul>
				</dd>
			</dl>
		{/if}
		<WeekNote {phase} jobs={next.jobs} {orderIn} {ready} {checklistHref} />
		{#if arrive && next.note}<p class="sub">{next.note}</p>{/if}
		{#if next.learning}<p class="sub">Someone is learning alongside you this week.</p>{/if}
		<TicketLinks
			swap={next.jobs.length ? `/my/swap?id=${encodeURIComponent(next.id)}` : ''}
			checklist={{
				href: checklistHref,
				done: ready?.checklistDone ?? 0,
				steps: ready?.checklistSteps ?? 0
			}}
		/>
	</div>
</Card>

<style>
	.ticket {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
	}
	.date,
	.big {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: 700;
	}
	.when,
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
		font-weight: 600;
	}
	.thanks {
		color: var(--ink2);
	}
	.facts {
		display: grid;
		gap: var(--s-3) var(--s-8);
		margin: 0;
		padding: var(--s-4) 0;
		border-block: 1px solid var(--ln);
	}
	.fact dt {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: 500;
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
	/* The job is a link: what the job involves, a tap away (44px tall at least). */
	.job {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--jb);
		color: inherit;
		text-decoration: none;
		transition: box-shadow var(--dur-1) var(--press);
	}
	/* The job's words sit beside its name, not a fixed 10em away. */
	.job :global(.jc) {
		inline-size: auto;
	}
	.job :global(.nm) {
		overflow-wrap: normal;
	}
	.job:hover {
		box-shadow: inset 0 0 0 2px var(--ln2);
	}
	.job:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin-inline-start: auto;
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: 650;
	}
	.say {
		display: grid;
		gap: var(--s-2);
	}
	.said {
		margin: 0;
	}
	.two {
		display: grid;
		/* Two across while each button can hold its words on one line, stacked below that. */
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
		gap: var(--s-3);
	}
	/* The forms are only wrappers: their button is the grid cell. */
	.two > :global(form) {
		display: contents;
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-weight: 600;
	}
	.ready {
		display: grid;
		gap: var(--s-3);
	}
	.waiting {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		color: var(--ink);
		font-weight: 650;
		text-decoration: none;
	}
	.waiting:hover {
		text-decoration: underline;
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
	@media (min-width: 720px) {
		.facts {
			grid-template-columns: auto 1fr;
		}
		/* No arrival time: the job strip is the whole row, not the first two thirds. */
		.facts:not(:has(.big)) {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.note::before {
		content: ' · ';
		white-space: pre;
	}
	/* Phone: date, job, the answer and four links in about 330px (the checklist percent is the
	   count in its link). The job is one 56px line; its words ("What this job involves") stay
	   for screen readers and show from 720px. */
	@media (max-width: 719.98px) {
		.ticket {
			gap: var(--s-3);
		}
		.date {
			font-size: var(--t-xl);
		}
		.facts {
			padding: 0;
			border: 0;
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
		.fact:has(.big) {
			display: flex;
			align-items: baseline;
			gap: var(--s-3);
		}
		.big {
			font-size: var(--t-xl);
		}
		.jobs {
			grid-template-columns: minmax(0, 1fr);
		}
		.job {
			flex-wrap: wrap;
			min-height: 56px;
			padding-block: var(--s-2);
			padding-inline: var(--s-3);
			gap: var(--s-3);
		}
		.job :global(.jc) {
			inline-size: auto;
		}
		.job .sub {
			/* Never cut: the words wrap under the job name when the row is narrow. */
			min-width: 0;
			flex: 1 1 8rem;
		}
		.ready-bar,
		.ready:has(> .ready-bar:only-child) {
			display: none;
		}
	}
</style>
