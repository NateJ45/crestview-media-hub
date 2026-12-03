<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// My Sundays: one lead, the next shift (NextShift: when, arrive by, job, the answer, how ready
	// you are, who is beside you and the ways into the day), then "Your next Sundays", Pending and
	// Confirmed (a quiet Confirm right in the row). From 1024px two columns: the ticket and the
	// Sundays left; right, the "Get set up" checklist on top, then what needs you (cover asks, open
	// jobs), fixes and notes, and one line for your path. On a phone one column, in the order of
	// the `order` classes below (the page uses display: contents columns): lead, cover asks, open
	// jobs, next Sundays, fixes, path, "Get set up". Lighter since 2026-11-30 (ACADEMY-PLAN phase 5):
	// Your year is on Progress, news in For you, dates and the calendar in My details, help is
	// /my/help. Learning lives in the Academy (/my/learn), not here.
	// The lead follows the clock (service-status.ts): Live during your service (the checklist and
	// "Something's wrong?" instead of the answer buttons), and once your last service that day
	// has ended a calm "Thanks for serving today" over the NEXT Sunday's ticket.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { atValue, previewWords } from '#lib/home/preview.js';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { serviceState } from '#lib/service-day.js';
	import { inWords, serviceStatus } from '#lib/service-status.js';
	import { arriveBy, servingToday } from '#lib/team-morning.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import CoverAsks from './CoverAsks.svelte';
	import BoardCard from './BoardCard.svelte';
	import SundayList from '#lib/components/team/SundayList.svelte';
	import OpenJobs from '#lib/components/team/OpenJobs.svelte';
	import FirstRunCard from '#lib/components/team/FirstRunCard.svelte';
	import InstallHint from '#lib/components/pwa/InstallHint.svelte';
	import WelcomePanel from '#lib/components/team/WelcomePanel.svelte';
	import FirstSundayNotes from '#lib/components/team/FirstSundayNotes.svelte';
	import NextShift from '#lib/components/team/NextShift.svelte';
	import ShadowHero from '#lib/components/team/ShadowHero.svelte';
	import { Answers } from '#lib/components/team/answers.svelte.js';
	import { showFirstRun } from '#lib/first-run.js';
	import { weekPhase } from '#lib/arrival.js';
	import { stepsLeftWords } from '#lib/page-aside.js';
	import HomeModules from '#lib/components/home/HomeModules.svelte';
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
		// Sunday mode follows the clock: on a service day the home asks again every two minutes,
		// so arriving becomes "on now" without a reload (never in a preview).
		const phase = setInterval(() => {
			if (data.home && data.home.phase !== 'none' && !data.preview)
				if (document.visibilityState === 'visible') void invalidate('rota:data');
		}, 120_000);
		return () => {
			clearInterval(tick);
			clearInterval(phase);
		};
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

<!-- Home base (teamFocus on): module 2's cards, the same components as the page below, in three
     parts: the ticket (beside the greeting), what needs you (cover asks and open jobs, under the
     greeting) and the later Sundays. Step 4b replaces the path row with "Pick up". -->
{#snippet ticketCard(c: { empty: boolean })}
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
			oncant={(c2) => (sheetFor = c2)}
		/>
	{:else if c.empty && !bare}
		<Card label="Your next Sunday">
			<EmptyState title="No Sundays for you just yet" icon="calendar">
				When the coordinators put you on the rota, it shows here straight away.
				{#snippet action()}
					<Button variant="secondary" href="/my/this-sunday">See who's on this Sunday</Button>
				{/snippet}
			</EmptyState>
		</Card>
	{/if}
{/snippet}

{#snippet needsCards()}
	<div id="requests">
		<CoverAsks
			requests={data.requests}
			result={form && 'request' in form
				? (form as { request?: string; filled?: boolean; message?: string })
				: null}
		/>
	</div>
	<div id="open-jobs"><OpenJobs jobs={data.openJobs} result={offerResult} /></div>
{/snippet}

{#snippet laterCards()}
	{#if !bare}
		<Card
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
				<SundayList sundays={shown} {answers} oncant={(c2) => (sheetFor = c2)} />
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
		</Card>
	{/if}
	<FirstSundayNotes view={notesView} today={data.today} />
	{#if data.path && !bare}
		<Card sem="path" title="Your path" pad="flush">
			<ul class="ui-list">
				<ListRow
					title="Next: {data.path.title}"
					meta="{data.path.label} path, {stepsLeftWords(data.path.total - data.path.done)}"
					href="/my/learn/paths?job={data.path.job}"
				/>
			</ul>
		</Card>
	{/if}
{/snippet}

{#snippet welcomeCard()}
	{#if welcome}<WelcomePanel {welcome} plan={data.newcomer.plan} firstRun={data.firstRun} />{/if}
{/snippet}

{#snippet setUpCard(card: 'card' | 'install')}
	{#if card === 'card'}
		<FirstRunCard state={data.firstRun} calendar={data.calendar} />
	{:else}
		<InstallHint />
	{/if}
{/snippet}

{#if data.home}
	<div class="page-wrap page-col">
		{#if data.preview}
			<!-- "Show this home as of" (coordinators): read only. Every control below is switched off
			     and the server refuses a write sent from this address. -->
			<div class="preview-bar" role="status">
				<Icon name="clock" size={18} stroke={2.3} />
				<p>
					<strong>Preview as of {previewWords(data.preview.value)}.</strong>
					Nothing you press here is saved.
				</p>
				<Button variant="secondary" size="sm" href="/my">Back to the real home</Button>
			</div>
		{/if}
		<fieldset class="ro" disabled={!!data.preview}>
			<HomeModules
				modules={data.home.modules}
				hasLater={!bare || !!data.path}
				hasNeeds={data.requests.length > 0 || data.openJobs.length > 0}
				ticket={ticketCard}
				needs={needsCards}
				later={laterCards}
				welcome={welcomeCard}
				setUp={setUpCard}
				here={data.here}
				live={data.live}
				preview={!!data.preview}
			/>
		</fieldset>
		{#if can(data.myRoles, 'rota.read')}
			<!-- Coordinators: open the home as it looks at another moment, before a real Sunday. -->
			<form class="as-of" method="GET" action="/my">
				<label for="home-at">Show this home as of</label>
				<input
					id="home-at"
					class="at-input"
					type="datetime-local"
					name="at"
					value={atValue(data.preview?.value)}
					required
				/>
				<Button type="submit" variant="secondary" size="sm">Show</Button>
			</form>
		{/if}
		<p class="more-link" data-tour="my-more">
			Away dates and your calendar are in <a href="/my/details?view=availability">My details</a>.
			{#if can(data.myRoles, 'admin.enter')}<a href="/admin">Open the coordinator area</a>.{/if}
			Questions? Ask {s.coordinators || 'the coordinators'}.
		</p>
	</div>
{:else}
	<div class="page-wrap page-col">
		<PageHeader title={welcome ? `Welcome, ${data.rota}` : `${hello}, ${data.rota}`} {status} />

		<!-- One column on a phone, in this order: the next shift, what needs you (cover asks, open jobs),
	     your next Sundays, fixes and news, your path, "Get set up". From 1024px two columns: the
	     shift and the Sundays on the left; "Get set up" on top, then what needs you, fixes and
	     your path on the right. -->
		<div class="my">
			<div class="mainc">
				<div class="b-lead">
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
									<Button variant="secondary" href="/my/this-sunday">
										See who's on this Sunday
									</Button>
								{/snippet}
							</EmptyState>
						</Card>
					{/if}
				</div>

				<!-- Getting started comes second on a phone: the hero (your next Sunday and "I'll be
			     there") is always the first thing. -->
				{#if welcome}<div class="b-welcome">
						<WelcomePanel {welcome} plan={data.newcomer.plan} firstRun={data.firstRun} />
					</div>{/if}

				{#if !bare}<div class="b-sundays">
						<Card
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
						</Card>
					</div>{/if}
			</div>
			<div class="sidec">
				<!-- Last on a phone, on top of the right column from 1024px. -->
				{#if showFirst && !welcome}<div class="b-first" data-tour="first-run">
						<FirstRunCard state={data.firstRun} calendar={data.calendar} />
					</div>{:else if !welcome && installHint}<div class="b-first"><InstallHint /></div>{/if}
				<div class="b-requests" id="requests">
					<CoverAsks
						requests={data.requests}
						result={form && 'request' in form
							? (form as { request?: string; filled?: boolean; message?: string })
							: null}
					/>
				</div>
				<div class="b-jobs" id="open-jobs">
					<OpenJobs jobs={data.openJobs} result={offerResult} />
				</div>
				<div class="stack b-fixes">
					{#if morning && next}
						<BoardCard sem="fixes" id="fixes" title="Something's wrong?">
							<!-- The one help door (DESIGN.md "One help door"): one row, one place. -->
							<ul class="ui-list">
								<ListRow
									sem="act-report"
									title="Get help now"
									meta="Quick cards for your job, the guides and the problem form"
									href="/my/help"
								/>
							</ul>
						</BoardCard>
					{/if}

					<FirstSundayNotes view={notesView} today={data.today} />
				</div>
				<!-- One line for your path (ACADEMY-PLAN phase 5). Your year is on Progress, news is in
			     For you, dates and the calendar are in My details. -->
				{#if data.path && !bare}<div class="b-path">
						<Card sem="path" title="Your path" pad="flush">
							<ul class="ui-list">
								<ListRow
									title="Next: {data.path.title}"
									meta="{data.path.label} path, {stepsLeftWords(data.path.total - data.path.done)}"
									href="/my/learn/paths?job={data.path.job}"
								/>
							</ul>
						</Card>
					</div>{/if}
			</div>
		</div>

		<p class="more-link" data-tour="my-more">
			Away dates and your calendar are in <a href="/my/details?view=availability">My details</a>.
			{#if can(data.myRoles, 'admin.enter')}<a href="/admin">Open the coordinator area</a>.{/if}
			Questions? Ask {s.coordinators || 'the coordinators'}.
		</p>
	</div>
{/if}

<CantMakeItSheet bind:card={sheetFor} coordinators={s.coordinators} cover={data.cover} />

<style>
	/* A fieldset only switches the controls off in a preview; it draws nothing of its own. */
	.ro {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.preview-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sky-soft, var(--panel));
		color: var(--ink);
		box-shadow: 0 0 0 1px var(--edge);
	}
	.preview-bar p {
		flex: 1 1 16rem;
		margin: 0;
		min-width: 0;
	}
	.as-of {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.at-input {
		min-height: var(--control, 40px);
		padding: 0 var(--s-3);
		border: 1px solid var(--edge);
		border-radius: var(--r-md);
		background: var(--panel);
		color: var(--ink);
		font: inherit;
	}
</style>
