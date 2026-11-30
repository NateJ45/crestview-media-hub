<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// My Sundays: one lead, the next shift (NextShift: when, arrive by, job, the answer, how ready
	// you are, who is beside you and the ways into the day). Under it (beside it from 1280px) what
	// needs you, with a count: cover asks and the open jobs you could do. Then the Sundays after
	// it, Pending and Confirmed (confirm right in the row), news and fixes, your year, "Get set
	// up" until it is done or put away, and the rest folded under "More".
	// Learning lives in the Academy (/my/learn), not here.
	// The lead follows the clock (service-status.ts): Live during your service (the checklist and
	// "Something's wrong?" instead of the answer buttons), and once your last service that day
	// has ended a calm "Thanks for serving today" over the NEXT Sunday's ticket.
	import { onMount } from 'svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { serviceState } from '#lib/service-day.js';
	import { inWords, serviceStatus } from '#lib/service-status.js';
	import { TROUBLESHOOTING_HREF, arriveBy, fixesFor, servingToday } from '#lib/team-morning.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { PROBLEM_FORM_URL } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import CoverAsks from './CoverAsks.svelte';
	import BoardCard from './BoardCard.svelte';
	import SundayList from '#lib/components/team/SundayList.svelte';
	import NewsCard from './NewsCard.svelte';
	import OpenJobs from '#lib/components/team/OpenJobs.svelte';
	import YourYear from '#lib/components/team/YourYear.svelte';
	import PathCard from '#lib/components/team/PathCard.svelte';
	import YouCard from '#lib/components/team/YouCard.svelte';
	import FirstRunCard from '#lib/components/team/FirstRunCard.svelte';
	import InstallHint from '#lib/components/pwa/InstallHint.svelte';
	import WelcomePanel from '#lib/components/team/WelcomePanel.svelte';
	import FirstSundayNotes from '#lib/components/team/FirstSundayNotes.svelte';
	import MoreFold from '#lib/components/team/MoreFold.svelte';
	import NextShift from '#lib/components/team/NextShift.svelte';
	import ShadowHero from '#lib/components/team/ShadowHero.svelte';
	import { Answers } from '#lib/components/team/answers.svelte.js';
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
		myGroups.flatMap((g) =>
			g.members.filter((m) => !m.you && !m.needed).map((m) => ({ name: m.name, role: m.role }))
		)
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
	const answers = new Answers();
	const FIRST = 4;
	let showAll = $state(false);
	// The list under the lead leaves out a Sunday that is already the lead.
	const later = $derived(overNow ? s.upcoming.filter((c) => c.id !== next?.id) : s.upcoming);
	const shown = $derived(showAll ? later : later.slice(0, FIRST));
	onMount(() => {
		now = new Date();
		const h = now.getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const tick = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(tick);
	});
	// A refused confirm (the row changed under them) says why, under the button. A confirm or a
	// taken-back answer that went through says nothing here: the toast (with Undo) is enough, and
	// "Not yet" is never red.
	const confirmProblem = $derived(
		form &&
			!('request' in form) &&
			!('offerKey' in form) &&
			!('confirmed' in form) &&
			typeof form.message === 'string'
			? form.message
			: ''
	);

	const ready = $derived(thanks ? null : s.ready);
	// "Get set up" (first-run.ts): until every step is done or "Not now".
	const showFirst = $derived(showFirstRun(data.firstRun, !!data.calendar));
	// One hint about the home screen, until it is done or put away (per person, in D1).
	const installHint = $derived(
		!data.firstRun.done.some((s) => s === 'home-screen' || s === 'install-hint')
	);
	// While someone is new the welcome leads, and an empty schedule is not drawn at all.
	const welcome = $derived(data.newcomer.welcome);
	// A planned first Sunday that comes before any Sunday of your own leads as "shadowing": one
	// next Sunday everywhere (the welcome panel and the pack name the same date).
	const shadow = $derived.by(() => {
		const p = data.newcomer.plan;
		if (!p || p.date.slice(0, 10) < data.today) return null;
		return !next || p.date.slice(0, 10) < next.date.slice(0, 10) ? p : null;
	});
	const shadowDays = $derived(
		shadow
			? Math.round(
					(Date.parse(`${shadow.date.slice(0, 10)}T12:00:00Z`) -
						Date.parse(`${data.today}T12:00:00Z`)) /
						864e5
				)
			: 0
	);
	const bare = $derived(!!welcome && !next && !shadow);
	// "Showing someone the ropes" only for a Sunday you are on yourself, with that day's job.
	const notesView = $derived({
		...data.newcomer,
		showing: data.newcomer.showing.filter((sh) =>
			[s.next, ...s.upcoming].some(
				(c) =>
					!!c &&
					!c.away &&
					c.date.slice(0, 10) === sh.date.slice(0, 10) &&
					c.jobs.some((j) => j.tone === sh.tone)
			)
		)
	});
	// While your service is on air the answer buttons give way to the checklist.
	const live = $derived(daysTo === 0 && onDay.state === 'live');
	const lamp = $derived(
		daysTo === 0 && onDay.service
			? {
					state: onDay.state,
					text:
						onDay.state === 'live'
							? `${onDay.service.name} should be on air now`
							: `${onDay.service.name} in ${inWords(onDay.minutes)}`
				}
			: null
	);
	// Mon to Wed: what's coming; Thu to Sat: arrive by and the checklist; the day: This Sunday.
	const phase = $derived(weekPhase(data.today, next?.date));
	const offerResult = $derived(
		form && 'offerKey' in form ? (form as { offerKey?: string; message?: string }) : null
	);
	const arrive = $derived(next ? arriveBy(next.jobs) : null);
	const status = $derived(
		morning && next
			? `Today you're on ${[...new Set(next.jobs.map((j) => j.role))].join(' and ')}.`
			: !next
				? 'Your Sundays, your checklist and swaps, all in one place.'
				: answers.isYes(next.id, next.confirmed)
					? "You've said you'll be there. Thank you."
					: 'Let us know if you can make your next Sunday.'
	);
</script>

<svelte:head><title>My Sundays · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title={welcome ? `Welcome, ${data.rota}` : `${hello}, ${data.rota}`} {status} />

	<!-- One column on a phone, in this order: the next shift, what needs you (cover asks, open jobs),
	     your next Sundays, fixes and news, your year, your path, "Get set up". From 1280px two
	     columns: the shift and the Sundays on the left, what needs you and your numbers on the right. -->
	<div class="my">
		<div class="mainc">
			<div class="o1">
				{#if shadow}
					<ShadowHero plan={shadow} daysTo={shadowDays} />
				{:else if next}
					<NextShift
						{next}
						{answers}
						{thanks}
						{daysTo}
						{arrive}
						{lamp}
						{live}
						{ready}
						{phase}
						orderIn={data.orderIn}
						{beside}
						waiting={data.requests.length}
						problem={confirmProblem}
						here={data.here?.date === next.date.slice(0, 10) ? data.here : null}
						oncant={(c) => (sheetFor = c)}
					/>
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
					link={next && (shadow || !next.jobs.length)
						? { href: '/my/swap', label: 'Offer a swap' }
						: undefined}
					pad="flush"
				>
					{#if later.length}
						<SundayList sundays={shown} {answers} oncant={(c) => (sheetFor = c)} />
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
			<div class="o2" id="requests">
				<CoverAsks
					requests={data.requests}
					result={form && 'request' in form
						? (form as { request?: string; filled?: boolean; message?: string })
						: null}
				/>
			</div>
			<div class="o3" id="open-jobs"><OpenJobs jobs={data.openJobs} result={offerResult} /></div>
			<div class="stack o5">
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

				<FirstSundayNotes view={notesView} today={data.today} />
				{#if data.news.unread > 0}<NewsCard {...data.news} />{/if}
			</div>
			<!-- Phone: one compact "You" card. From 720px the three full cards. -->
			{#if !bare}<div class="o6 you-narrow">
					<YouCard
						{year}
						xp={data.xpRail && data.rota
							? { level: data.xpRail.level, title: data.xpRail.title, xp: data.xpRail.xp }
							: null}
						step={data.path}
					/>
				</div>{/if}
			{#if !bare}<div class="o6 you-wide">
					<YourYear
						{year}
						today={data.today}
						level={data.xpRail && data.rota
							? { level: data.xpRail.level, title: data.xpRail.title, xp: data.xpRail.xp }
							: null}
					/>
				</div>{/if}
			{#if data.path}<div class="o7 you-wide"><PathCard step={data.path} /></div>{/if}
		</div>
	</div>

	<MoreFold
		open={!!offerResult}
		note="Calendar, away days{data.news.items.length && data.news.unread === 0 ? ' and news' : ''}"
	>
		<div class="board">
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
	.hint {
		margin: 0;
		padding: var(--s-3) var(--s-5);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
