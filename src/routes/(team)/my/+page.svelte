<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// My Sundays: one lead, the next Sunday as a ticket (when, arrive by, job, where, who is
	// beside you, one answer, the week's note and the ways into the day). Beside it (under it on a
	// phone) only what needs an answer: cover asks, unread news, and on a serving day the quick
	// fixes. Then the Sundays after it, "Get set up" until it is done or put away, and the rest
	// folded under "More".
	// Learning lives in the Academy (/my/learn), not here.
	// The lead follows the clock (service-status.ts): Live during your service (the checklist and
	// "Something's wrong?" instead of the answer buttons), and once your last service that day
	// has ended a calm "Thanks for serving today" over the NEXT Sunday's ticket.
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		JobCell,
		ListRow,
		PageHeader,
		StatusLamp,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { serviceState } from '#lib/service-day.js';
	import { inWords, serviceStatus } from '#lib/service-status.js';
	import { haptic, rise, vtName } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';
	import { TROUBLESHOOTING_HREF, arriveBy, fixesFor, servingToday } from '#lib/team-morning.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { PROBLEM_FORM_URL, longDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import CoverAsks from './CoverAsks.svelte';
	import BoardCard from './BoardCard.svelte';
	import SundayList from '#lib/components/team/SundayList.svelte';
	import NewsCard from './NewsCard.svelte';
	import OpenJobs from '#lib/components/team/OpenJobs.svelte';
	import WeekNote from '#lib/components/team/WeekNote.svelte';
	import YourYear from '#lib/components/team/YourYear.svelte';
	import LevelChip from '#lib/components/game/LevelChip.svelte';
	import PathCard from '#lib/components/team/PathCard.svelte';
	import FirstRunCard from '#lib/components/team/FirstRunCard.svelte';
	import InstallHint from '#lib/components/pwa/InstallHint.svelte';
	import WelcomePanel from '#lib/components/team/WelcomePanel.svelte';
	import FirstSundayNotes from '#lib/components/team/FirstSundayNotes.svelte';
	import MoreFold from '#lib/components/team/MoreFold.svelte';
	import TicketLinks from '#lib/components/team/TicketLinks.svelte';
	import { showFirstRun } from '#lib/first-run.js';
	import { paceLine, withTodayServed } from '#lib/my-year.js';
	import { weekPhase } from '#lib/arrival.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.sundays);
	let now = $state(new Date());
	// The first Sunday on the rota for you, and its services (for the live/next lamp).
	const first = $derived(s.next);
	const firstDay = $derived({
		isoDate: first?.date.slice(0, 10) ?? '',
		services: first
			? [
					...new Map(
						first.jobs
							.flatMap((j): [string, string | null][] => [
								[j.service, j.time],
								// Photo and Video: the day runs until the later service is over too.
								[`${j.service}, later`, j.also ?? null]
							])
							.filter((e): e is [string, string] => !!e[1])
					).entries()
				].map(([name, time]) => ({ name, time }))
			: []
	});
	const onDay = $derived(serviceStatus(now, firstDay));
	// Served today and every service of yours is over: thank them and lead with the next Sunday.
	// Over while the page is open (the server already drops a row that was over when it loaded).
	const overNow = $derived(
		servingToday(first, data.today) &&
			serviceState(now, firstDay.isoDate, firstDay.services) === 'over'
	);
	const thanks = $derived(s.servedToday || overNow);
	// "Your year" agrees with the thanks line: today counts as served once it shows.
	const year = $derived.by(() => {
		if (!thanks) return data.year;
		const y = withTodayServed(data.year, data.today);
		return { ...y, pace: paceLine(y) };
	});
	const next = $derived(
		overNow ? (s.upcoming.find((c) => c.jobs.length > 0 && !c.away) ?? null) : first
	);
	const t = $derived(data.team);
	const teamGroups = $derived(t.rows.flatMap((r) => r.groups));
	// On a day you serve, the ticket also carries the live/next lamp and the arrive-by time.
	const morning = $derived(servingToday(next, data.today));
	const myGroups = $derived(
		next && t.date === next.date ? teamGroups.filter((g) => g.members.some((m) => m.you)) : []
	);
	// Who is on the same services as you (never you, never an empty slot).
	const beside = $derived(
		myGroups.flatMap((g) => g.members.filter((m) => !m.you && !m.needed).map((m) => ({ ...m })))
	);
	const daysTo = $derived(
		next
			? Math.round(
					(Date.parse(`${next.date}T12:00:00Z`) - Date.parse(`${data.today}T12:00:00Z`)) / 864e5
				)
			: null
	);

	let hello = $state('Hello');
	let sheetFor = $state<SundayCard | null>(null);
	const FIRST = 8;
	let showAll = $state(false);
	// The list under the board leaves out a Sunday that is already the lead.
	const later = $derived(overNow ? s.upcoming.filter((c) => c.id !== next?.id) : s.upcoming);
	const shown = $derived(showAll ? later : later.slice(0, FIRST));
	onMount(() => {
		now = new Date();
		const h = now.getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const tick = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(tick);
	});
	// A refused confirm (the row changed under them) says why, under the button.
	const confirmProblem = $derived(
		form && !('request' in form) && !('offerKey' in form) && !form.confirmed && form.message
			? form.message
			: ''
	);
	let saying = $state(false);
	// The answer as just tapped, shown before the hub replies; cleared once the data reloads.
	let said = $state<{ id: string; yes: boolean } | null>(null);
	const confirmed = $derived(next ? (said?.id === next.id ? said.yes : next.confirmed) : false);
	// "I'll be there" and "Change my mind" each undo the other from the toast. Both are D1 only
	// (nothing goes to the Sheet, nobody is emailed), so the answer flips at once and goes back
	// with an error toast if the hub refuses. ("I can't make it" never gets an undo: it emails
	// the coordinators.)
	// The answer swaps one button for the other, so focus would fall to the page top: it moves
	// to the replacement ("Change my mind" after "I'll be there", and back), and the toast's
	// live region says what happened. Only when focus was on the answer (or already lost).
	let sayEl = $state<HTMLElement>();
	let keepAnswerFocus = false;
	async function refocusAnswer() {
		if (!keepAnswerFocus) return;
		await tick();
		const a = document.activeElement;
		// Already on a live answer control, or somewhere else on purpose: leave it.
		const lost = !a || a === document.body || a === sayEl || !!a.closest('.toast');
		if (!lost) return;
		sayEl?.querySelector<HTMLElement>('form button[type="submit"]')?.focus();
	}
	// The palette's "Confirm my next Sunday" lands on /my#answer: focus the answer itself.
	afterNavigate(({ to }) => {
		if (to?.url.hash !== '#answer') return;
		keepAnswerFocus = true;
		void refocusAnswer().then(() => (keepAnswerFocus = false));
	});
	function sayIt(id: string, yes: boolean) {
		return {
			before: ({ cancel, formElement }: { cancel: () => void; formElement: HTMLFormElement }) => {
				if (saying) return cancel();
				keepAnswerFocus = formElement.contains(document.activeElement);
			},
			busy: (b: boolean) => (saying = b),
			optimistic: () => {
				if (yes) {
					playSound('confirm');
					haptic('done');
				}
				said = { id, yes };
				void refocusAnswer();
				return () => {
					said = null;
					void refocusAnswer();
				};
			},
			after: (r: { type: string }) => {
				said = null;
				void refocusAnswer();
				if (r.type !== 'success') return;
				toast.show({
					message: yes ? "Thanks, you'll be there." : "Taken back. You're down as not yet.",
					tone: 'ok',
					undo: async () => {
						// From the toast (or Ctrl+Z): land back on the answer that is showing now.
						const fromAnswer = !!sayEl?.contains(document.activeElement);
						const fromToast = !!document.activeElement?.closest('.toast');
						await postAction(yes ? '/my?/unconfirm' : '/my?/confirm', { id });
						keepAnswerFocus = fromAnswer || fromToast;
						await refocusAnswer();
					}
				});
			}
		};
	}

	const ready = $derived(thanks ? null : s.ready);
	// "Get set up" (first-run.ts): until every step is done or "Not now".
	const showFirst = $derived(showFirstRun(data.firstRun, !!data.calendar));
	// One hint about the home screen, until it is done or put away (per person, in D1).
	const installHint = $derived(
		!data.firstRun.done.some((s) => s === 'home-screen' || s === 'install-hint')
	);
	// While someone is new the welcome leads, and an empty schedule is not drawn at all.
	const welcome = $derived(data.newcomer.welcome);
	const bare = $derived(!!welcome && !next);
	// While your service is on air the answer buttons give way to the checklist.
	const live = $derived(daysTo === 0 && onDay.state === 'live');
	// Mon to Wed: what's coming; Thu to Sat: arrive by and the checklist; the day: This Sunday.
	const phase = $derived(weekPhase(data.today, next?.date));
	const offerResult = $derived(
		form && 'offerKey' in form ? (form as { offerKey?: string; message?: string }) : null
	);
	const checklistHref = $derived(next ? `/my/checklist?id=${encodeURIComponent(next.id)}` : '');
	const arrive = $derived(next ? arriveBy(next.jobs) : null);
	const status = $derived(
		morning && next
			? `Today you're on ${[...new Set(next.jobs.map((j) => j.role))].join(' and ')}.`
			: !next
				? 'Your Sundays, your checklist and swaps, all in one place.'
				: confirmed
					? "You've said you'll be there. Thank you."
					: 'Let us know if you can make your next Sunday.'
	);
</script>

<svelte:head><title>My Sundays · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title={welcome ? `Welcome, ${data.rota}` : `${hello}, ${data.rota}`} {status} />

	<!-- One column on a phone, in this order: a cover request (the urgent thing), the ticket, fixes
	     and news, the Sundays after it, your year, your path, "Get set up". From 1280px two columns:
	     the ticket and the Sundays on the left, what needs an answer and your numbers on the right. -->
	<div class="my">
		<div class="mainc">
			<div class="stack o2">
				{#if next}
					<Card tone="sky" pad="lg" label="Your next Sunday">
						<div class="ticket" style:view-transition-name={vtName('sunday', next.date)}>
							{#if thanks}
								<p class="thanks" role="status">
									<Icon name="heart" size={20} />Thanks for serving today. Here is your next Sunday.
								</p>
							{/if}
							<div class="tk-head">
								<h2 class="tk-date">{longDate(next.date)}</h2>
								<p class="tk-when">
									{#if daysTo !== null && daysTo > 1}
										In {daysTo} days
									{:else}
										{daysTo === 0 ? 'Today' : 'Tomorrow'}
									{/if}
								</p>
							</div>
							<!-- No arrival time on a special service: its note goes right under the date. -->
							{#if !arrive && next.note}<p class="sub">{next.note}</p>{/if}
							{#if daysTo === 0 && onDay.service}
								<p class="lamp" role="status">
									<StatusLamp state={onDay.state} />
									<span>
										{onDay.state === 'live'
											? `${onDay.service.name} should be on air now`
											: `${onDay.service.name} in ${inWords(onDay.minutes)}`}
									</span>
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
									<dt>Your job</dt>
									<dd>
										<ul class="jobs">
											{#each next.jobs as j (j.slot)}
												<li class="jobblock" style:background={`var(--${j.tone}bg)`}>
													<JobCell job={j.tone} name={j.role} />
													<span class="sub">
														{j.service}{j.time ? ` ${withAmPm(j.time)}` : ''}{j.also
															? ` and ${withAmPm(j.also)}`
															: ''}, {j.room}
													</span>
												</li>
											{/each}
										</ul>
									</dd>
								</div>
							</dl>

							<!-- The answer comes straight after the date, arrival and job, so it is on the first
						     screen of a phone; who is beside you and the week's notes follow it. Both states
						     take the same row height, so nothing moves when it flips. -->
							<div class="say" id="answer" data-tour="answer" bind:this={sayEl}>
								{#if live}
									<Button href={checklistHref} icon="check">Open the checklist</Button>
									<Button variant="secondary" href="#fixes">Something's wrong?</Button>
								{:else if confirmed}
									<div class="said" in:rise={{ duration: 140 }}>
										<StatusMark>You've said you'll be there</StatusMark>
										<form
											method="POST"
											action="?/unconfirm"
											use:busyEnhance={sayIt(next.id, false)}
										>
											<input type="hidden" name="id" value={next.id} />
											<Button variant="secondary" type="submit">Change my mind</Button>
										</form>
									</div>
								{:else}
									<form method="POST" action="?/confirm" use:busyEnhance={sayIt(next.id, true)}>
										<input type="hidden" name="id" value={next.id} />
										<Button type="submit" icon="check">I'll be there</Button>
									</form>
								{/if}
								{#if !live}
									<Button
										variant="secondary"
										href="/my/cant-make-it?id={encodeURIComponent(next.id)}"
										onclick={(e: MouseEvent) => {
											if (e.metaKey || e.ctrlKey || e.shiftKey) return;
											e.preventDefault();
											sheetFor = next;
										}}
									>
										I can't make it
									</Button>
								{/if}
							</div>
							{#if confirmProblem}<p class="problem" role="alert">{confirmProblem}</p>{/if}
							{#if beside.length}
								<dl class="fact beside">
									<dt>Beside you</dt>
									<dd>
										<ul class="jobs">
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
							<WeekNote {phase} jobs={next.jobs} orderIn={data.orderIn} {ready} {checklistHref} />
							{#if arrive && next.note}<p class="sub">{next.note}</p>{/if}
							{#if next.learning}
								<p class="sub">Someone is learning alongside you this week.</p>
							{/if}
							{#if !thanks}
								<TicketLinks
									swap={next.jobs.length ? `/my/swap?id=${encodeURIComponent(next.id)}` : ''}
									checklist={ready && ready.checklistSteps > 0
										? {
												href: checklistHref,
												done: ready.checklistDone,
												steps: ready.checklistSteps
											}
										: null}
								/>
							{/if}
						</div>
					</Card>
				{:else if !bare}
					<Card label="Your next Sunday">
						<EmptyState title="No Sundays for you just yet" icon="calendar">
							When the coordinators put you on the rota, it shows here straight away.
							{#snippet action()}
								<Button variant="secondary" href="/my/this-sunday">See who's on this Sunday</Button>
							{/snippet}
						</EmptyState>
					</Card>
				{/if}
			</div>

			<!-- Getting started comes second on a phone: the hero (your next Sunday and "I'll be
			     there") is always the first thing. -->
			{#if welcome}<div style="order: 2">
					<WelcomePanel {welcome} plan={data.newcomer.plan} firstRun={data.firstRun} />
				</div>{/if}

			{#if !bare}<Card
					class="o4"
					tour="next-sundays"
					sem="next-sundays"
					title="Your next Sundays"
					titleId="next-sundays"
					figure={later.length ? `${later.length}` : undefined}
					link={next ? { href: '/my/swap', label: 'Offer a swap' } : undefined}
					pad="flush"
				>
					{#if later.length}
						<SundayList sundays={shown} />
						{#if later.length > FIRST}
							<p class="hint">
								<Button
									size="sm"
									variant="secondary"
									aria-expanded={showAll}
									onclick={() => (showAll = !showAll)}
								>
									{showAll ? 'Show fewer Sundays' : `Show all ${later.length}`}
								</Button>
							</p>
						{/if}
					{:else}
						<p class="hint">Nothing else on the rota for you yet.</p>
					{/if}
				</Card>{/if}

			{#if showFirst && !welcome}<div class="o7" data-tour="first-run">
					<FirstRunCard state={data.firstRun} calendar={data.calendar} />
				</div>{:else if !welcome && installHint}<div class="o7"><InstallHint /></div>{/if}
		</div>
		<div class="sidec">
			<div class="o1">
				<CoverAsks
					requests={data.requests}
					result={form && 'request' in form
						? (form as { request?: string; filled?: boolean; message?: string })
						: null}
				/>
			</div>
			<div class="stack o3">
				{#if morning && next}
					<BoardCard sem="fixes" id="fixes" title="Something's wrong?">
						<ul class="ui-list">
							{#each fixesFor([...new Set(next.jobs.map((j) => j.tone))]) as f (f.href)}
								<ListRow title={f.title} href={f.href} sem="act-guide" />
							{/each}
							<ListRow
								sem="guides"
								title="Every troubleshooting guide"
								meta="Sound, slides, stream, cameras"
								href={TROUBLESHOOTING_HREF}
							/>
							<ListRow
								sem="act-report"
								title="Report a problem from Sunday"
								href={data.formsInApp ? '/my/problem' : PROBLEM_FORM_URL}
							/>
						</ul>
						<p class="hint">
							<Button variant="quiet" icon="search" onclick={() => openSearch()}>
								Search the guides
							</Button>
						</p>
					</BoardCard>
				{/if}

				<FirstSundayNotes view={data.newcomer} />
				{#if data.news.unread > 0}<NewsCard {...data.news} />{/if}
			</div>
			{#if !bare}<div class="o5">
					<YourYear {year} today={data.today} />
					{#if data.xpRail && data.rota}
						<LevelChip level={data.xpRail.level} title={data.xpRail.title} xp={data.xpRail.xp} />
					{/if}
				</div>{/if}
			{#if data.path}<div class="o6"><PathCard step={data.path} /></div>{/if}
		</div>
	</div>

	<MoreFold
		open={!!offerResult}
		note={data.openJobs.length
			? `${data.openJobs.length} open ${data.openJobs.length === 1 ? 'job' : 'jobs'}, calendar and away days`
			: 'Calendar and away days'}
	>
		<div class="board">
			<OpenJobs jobs={data.openJobs} result={offerResult} />
			{#if data.news.items.length && data.news.unread === 0}<NewsCard {...data.news} />{/if}
			<Card sem="dates" title="Dates and calendar" pad="flush">
				<ul class="ui-list">
					<ListRow
						title="When I can't serve"
						meta="Mark the Sundays you'll be away"
						href="/my/availability"
					/>
					{#if data.formsInApp}
						<ListRow
							title="Check in"
							meta="Your service, how often, days away"
							href="/my/check-in"
						/>
					{/if}
					{#if data.calendar}
						<ListRow
							title="Subscribe to your calendar"
							meta="Your Sundays in your calendar app"
							href="/my/calendar"
						/>
					{/if}
					{#if next}
						<ListRow
							title="Add this Sunday to my calendar"
							meta="A file your calendar app opens"
							href="/my/calendar.ics?id={encodeURIComponent(next.id)}"
						/>
					{/if}
					{#if can(data.myRoles, 'admin.enter')}
						<ListRow
							title="Open the coordinator area"
							meta="Schedule, roster and setup"
							href="/admin"
						/>
					{/if}
				</ul>
				<p class="hint">Questions? Ask {s.coordinators || 'the coordinators'}.</p>
			</Card>
		</div>
	</MoreFold>
</div>

<CantMakeItSheet bind:card={sheetFor} coordinators={s.coordinators} cover={data.cover} />

<style>
	.ticket {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.tk-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
	}
	.tk-date,
	.big {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: 700;
	}
	.tk-when,
	.sub,
	.hint {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.hint {
		padding: var(--s-3) var(--s-5);
	}
	.lamp {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin: 0;
		font-weight: 600;
	}
	.facts {
		display: grid;
		gap: var(--s-4) var(--s-8);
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
	.beside {
		margin: 0;
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.jobblock {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
	}
	.jobs li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.say,
	.said {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h-lg);
	}
	.thanks {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-weight: 600;
		color: var(--ink2);
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-weight: 600;
	}
	@media (min-width: 720px) {
		.facts {
			grid-template-columns: auto 1fr;
		}
	}
</style>
