<script lang="ts">
	// This Sunday, your job first (2026-12-06, DESIGN.md "This Sunday: your job first"): a slim
	// header, then for someone with a job that day one lead card (the job, when to arrive, the
	// checklist), this week's worship documents, and how the job works as a page to read (JobGuide).
	// Underneath, quieter: who is on (one board per service, the same tile as the order page's cue
	// grid), the "Schedule of service" strip and the aside (with you, more help, also this week).
	// Calling a service, the pre-flight taps and the problem report are shelved (sunday-shelf.ts):
	// their components are still here and draw nothing while their feature is on that list.
	import { isFirstService, serviceName, jobName, jobArrive } from '#lib/catalog.js';
	import { onMount, untrack } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import LiveNow from '#lib/components/live/LiveNow.svelte';
	import BoothReady from '#lib/components/live/BoothReady.svelte';
	import LiveDock from '#lib/components/live/LiveDock.svelte';
	import LiveStart from '#lib/components/live/LiveStart.svelte';
	import LiveReport from '#lib/components/live/LiveReport.svelte';
	import BoothDim from '#lib/components/live/BoothDim.svelte';
	import { fitFrame } from '#lib/fit-frame.js';
	import { LiveRunClient, liveSocket } from '#lib/live-run-client.svelte.js';

	import ServiceBoard from '#lib/components/team/ServiceBoard.svelte';
	import ScheduleStrip from '#lib/components/team/ScheduleStrip.svelte';
	import HelpLinks from '#lib/components/team/HelpLinks.svelte';
	import JobGuide from '#lib/components/team/JobGuide.svelte';
	import BandSetlist from '#lib/components/team/BandSetlist.svelte';
	import { sundayShelved } from '#lib/sunday-shelf.js';
	import HereButton from '#lib/components/team/HereButton.svelte';
	import RunTimeline from '#lib/components/console/RunTimeline.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import {
		ActionBar,
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		JobCell,
		PageAside,
		Ring,
		SlimHeader
	} from '#lib/components/ui/index.js';
	import { boardColumns } from '#lib/cue-grid.js';
	import { callTime, changedStations, stationState, type StationState } from '#lib/console.js';
	import { checklistRing } from '#lib/page-aside.js';
	import { vtName } from '#lib/motion.js';
	import { coverWords } from '#lib/sunday-cover.js';
	import { roomHref } from '#lib/chat-ui.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import { dayKind, noteHasTime } from '#lib/special-day.js';
	import type { Action } from '#lib/components/ui/action.js';
	import type { PageData } from '../../../routes/(team)/my/this-sunday/$types';

	let { data }: { data: PageData } = $props();
	const t = $derived(data.team);

	// Live Sunday: while a service is being called, the Now panel leads the page.
	// svelte-ignore state_referenced_locally
	const lr = new LiveRunClient(data.live, liveSocket(), () => invalidate('live:data'));
	$effect(() => {
		const next = data.live;
		untrack(() => lr.apply(next));
	});
	// Shelved: no run can start, so the page does not listen for one.
	const runOff = sundayShelved('live-run');
	// Not for a guardian viewing as their child: the live run is closed to them.
	onMount(() => {
		if (!runOff && !page.data.acting) lr.start();
	});
	const run = $derived(lr.state.run?.state === 'live' ? lr.state.run : null);
	// A run that starts or ends changes the boards.
	let seen = '';
	$effect(() => {
		const now = `${lr.state.run?.id}:${lr.state.run?.state}`;
		if (seen && now !== seen) void invalidate('live:data');
		seen = now;
	});
	// With the run shelved there is no pre-flight (its taps are for the caller): the board reads
	// as it does the day before.
	const dayOf = (rowId: string, service: string) => {
		const d = data.day[rowId + '|' + service];
		return runOff && d?.phase === 'preflight'
			? { ...d, phase: 'before' as const, stations: {} }
			: d;
	};
	const days = $derived(Object.values(data.day));
	const allDone = $derived(days.length > 0 && days.every((d) => d.phase === 'done'));
	const preflight = $derived(!runOff && days.some((d) => d.phase === 'preflight'));
	const groups = $derived(t.rows.flatMap((r) => r.groups));
	const gaps = $derived(groups.reduce((n, g) => n + g.members.filter((m) => m.needed).length, 0));

	// Your part: the jobs you are on, who is on beside you, how far the checklist is.
	const mine = $derived(groups.filter((g) => g.members.some((m) => m.you)));
	const beside = $derived(
		mine.flatMap((g) => g.members.filter((m) => !m.you && !m.needed).map((m) => ({ ...m, g })))
	);
	// A Photo or Video slot gets its field card beside the checklist (docs/REFERENCE.md "Field cards").
	// The booth's boards hold the booth's seats only, so a Photo or Video job that day is read from
	// your own jobs too (flow audit 2026-12-11: someone with a booth job and Photo got neither the
	// field card nor the brief).
	const cardJob = $derived(
		[...mine.flatMap((g) => g.members.filter((m) => m.you)), ...(data.myJobs ?? [])].find(
			(m) => m.tone === 'photo' || m.tone === 'video'
		)?.tone ?? null
	);
	const ring = $derived(checklistRing(data.ready));
	// A later day opened from My Sundays keeps its own order page too.
	const orderHref = $derived(
		data.picked ? `/my/this-sunday/order?date=${data.picked}&back=ahead` : '/my/this-sunday/order'
	);
	const briefHref = $derived(
		data.picked ? `/my/this-sunday/brief?date=${data.picked}` : '/my/this-sunday/brief'
	);
	// "Something's wrong?" opens the help cards (gear.read; shoots.read lands on Creative help).
	const canHelp = $derived(
		can(page.data.myRoles, 'gear.read') || can(page.data.myRoles, 'shoots.read')
	);
	const checklistHref = $derived(
		data.mineId ? `/my/checklist?id=${encodeURIComponent(data.mineId)}` : '/my/checklist'
	);

	// The phone bar (DESIGN.md "Cue grid and station tiles", "This Sunday on a phone"): the one
	// action of the moment for a person with a job that day, by the thumb. Pre-flight: the same
	// station step as the button under your board. Else the arrival tap while its window is open.
	// Else the checklist. Never while a run is live (the live strip is there) or once the day is done.
	let clock = $state(Date.now());
	onMount(() => {
		const tick = setInterval(() => (clock = Date.now()), 15_000);
		return () => clearInterval(tick);
	});
	let hereBusy = $state(false);
	const myStation = $derived.by(() => {
		for (const r of t.rows) {
			for (const g of r.groups) {
				const d = dayOf(r.id, g.service);
				const m = g.members.find((x) => x.you);
				if (!m || d?.phase !== 'preflight') continue;
				const c = d.stations[m.role];
				const step = !c?.here ? 'here' : !c.ready ? 'ready' : 'not-ready';
				return { step, service: g.service } as const;
			}
		}
		return null;
	});
	const hereToday = $derived(
		data.here && data.here.date === t.date?.slice(0, 10) ? data.here : null
	);
	const hereOpen = $derived(
		!!hereToday &&
			!hereToday.checkedInAt &&
			clock >= Date.parse(hereToday.opensAt) &&
			clock <= Date.parse(hereToday.closesAt)
	);
	const ticks = $derived(
		data.ready && data.ready.checklistSteps > 0
			? `${data.ready.checklistDone} of ${data.ready.checklistSteps}`
			: ''
	);
	const hasBar = $derived(!!t.date && mine.length > 0 && !run && !allDone);
	// The lead card's facts: each job you hold, with its service, time, room and when to arrive.
	const myJobs = $derived(data.myJobs ?? []);
	const arriveBy = $derived(myJobs.find((j) => j.arrive)?.arrive ?? null);
	const barChecklist = $derived<Action>({
		label: ticks ? `Checklist ${ticks}` : 'Checklist',
		href: checklistHref
	});
	const bar = $derived.by((): { primary: Action; secondary?: Action; quiet?: boolean } | null => {
		if (!hasBar) return null;
		if (myStation) {
			const { step, service } = myStation;
			const say = () => void lr.say(step, { service });
			if (step === 'here')
				return {
					primary: { label: "I'm here", icon: 'hand', onclick: say, busy: lr.busy },
					secondary: barChecklist
				};
			if (step === 'ready')
				return {
					primary: { label: 'Station ready', icon: 'check', onclick: say, busy: lr.busy },
					secondary: barChecklist
				};
			return {
				primary: { label: 'Not ready after all', icon: 'close', onclick: say, busy: lr.busy },
				secondary: barChecklist,
				quiet: true
			};
		}
		if (hereOpen)
			return {
				primary: {
					label: "I'm here",
					icon: 'check',
					type: 'submit',
					form: 'here-form',
					busy: hereBusy
				},
				secondary: barChecklist
			};
		// Otherwise no dock: the lead card's row of three (Checklist first) holds the checklist on a
		// phone, near the top, so it is never on screen twice (flow audit 2026-12-11).
		return null;
	});
	// A special service (a concert) on its own day: named by its day, its boards compact, and
	// Sunday's order and documents labelled as Sunday's so nobody mixes the two up.
	const kind = $derived(dayKind(t.date, t.rows));
	const sundayLabel = $derived(
		data.sundayAfter
			? new Date(data.sundayAfter + 'T00:00:00Z').toLocaleDateString('en-US', {
					weekday: 'long',
					month: 'long',
					day: 'numeric',
					timeZone: 'UTC'
				})
			: ''
	);
	const orderLabel = $derived(
		kind.special
			? 'Order of service'
			: data.worship?.ordered.length
				? "This Sunday's order"
				: 'The usual order'
	);

	// The run of service: yours if you serve (your job's call time), else the first service's.
	const runFor = $derived.by(() => {
		if (!t.date) return null;
		const g = mine[0] ?? groups.find((x) => x.time);
		if (!g?.time) return null;
		const m = g.members.find((x) => x.you);
		const arrive = m ? jobArrive(m.role) : 60;
		return {
			isoDate: t.date.slice(0, 10),
			time: g.time,
			arrive,
			tone: m?.tone ?? ('sky' as const)
		};
	});

	// The schedule strip follows your service, else the first one on the page. A service added in
	// the hub has no order of service, so no strip.
	const stripService = $derived.by(() => {
		const service = (mine[0] ?? groups[0])?.service ?? 'Traditional';
		return isFirstService(service) ? service : null;
	});
	/** Station count per board, in page order, for the proportional columns. */
	const boards = $derived(groups.map((g) => g.members.length));
	const weekIn = $derived(
		!!stripService && (data.worship?.ordered.includes(stripService) ?? false)
	);

	// A station lamp that changes because the rota did (a person put in, a confirmation, a gap
	// closed by the Sheet) glows once. The first load never glows.
	const keyOf = (rowId: string, g: string, role: string) => rowId + '|' + g + '|' + role;
	const states = $derived(
		new Map<string, StationState>(
			t.rows.flatMap((r) =>
				r.groups.flatMap((g) =>
					g.members.map((m) => [keyOf(r.id, g.title, m.role), stationState(m)] as const)
				)
			)
		)
	);
	let lamps: ReadonlyMap<string, StationState> | null = null;
	let lit = $state<string[]>([]);
	$effect(() => {
		const now = states;
		if (lamps) {
			const changed = changedStations(lamps, now);
			if (changed.length) {
				lit = changed;
				setTimeout(() => (lit = []), 900);
			}
		}
		lamps = now;
	});
	/** The roles on one board whose lamp just changed. */
	const litRoles = (rowId: string, g: string) =>
		lit.filter((k) => k.startsWith(rowId + '|' + g + '|')).map((k) => k.split('|')[2]);

	const weekdayOf = (iso: string) => longDate(iso).split(',')[0];
	/** "December 6" for the Sunday button. */
	const shortDay = (iso: string) => longDate(iso).split(', ').slice(1).join(', ');
	const label = (name: string) => (name === data.rota ? `You (${name})` : name);
	const time = (v: string | null, title = '') =>
		v ? withAmPm(v) : noteHasTime(title) ? '' : 'Time in the note';
	// Today's services are over: the page has moved on, and a coordinator keeps the recap in reach
	// (not while the recap is shelved).
	const recapHref = $derived(
		!sundayShelved('recap') && data.afterToday && can(page.data.myRoles ?? [], 'recap.manage')
			? `/admin/recap?date=${data.afterToday}`
			: ''
	);
	const status = $derived(
		t.date
			? [
					longDate(t.date),
					// "Is Sunday covered?" in the words Needs you and the Schedule use (sunday-cover.ts).
					run
						? `${serviceName(run.service)} is live`
						: allDone
							? 'Done'
							: t.cover
								? coverWords(t.cover)
								: gaps
									? `${gaps} ${gaps === 1 ? 'job' : 'jobs'} still needed`
									: ''
				]
					.filter(Boolean)
					.join(', ')
			: undefined
	);
</script>

<div class="page-wrap page-col ts num-mono">
	<PageAside label="Your part of this Sunday">
		<div class="frame" class:live={!!run} use:fitFrame={!!run}>
			<div class="fscroll">
				<div
					class:livehead={!!run}
					style:view-transition-name={t.date ? vtName('sunday', t.date) : undefined}
				>
					<SlimHeader
						title={t.date ? kind.title : 'No services coming up'}
						back={{ href: '/my', label: 'My Sundays' }}
						{status}
					>
						{#snippet end()}
							<LiveStart {lr} services={data.starts} />
							<LiveReport {lr} />
							{#if preflight && !run}<BoothDim {lr} />{/if}
							{#if preflight && !run && data.upkeepDue}
								<!-- Quiet: a link, never a lamp. Gear upkeep that has come round (docs/REFERENCE.md "Gear"). -->
								<Button variant="quiet" size="sm" href="/my/gear/upkeep" icon="clock">
									{data.upkeepDue} gear {data.upkeepDue === 1 ? 'job' : 'jobs'} due
								</Button>
							{/if}
						{/snippet}
					</SlimHeader>
				</div>

				{#if !t.date}
					<Card pad="lg" label="No services">
						<EmptyState title="Nothing on the rota yet" icon="calendar">
							When the leaders add the next Sundays, the team shows here.
							{#snippet action()}
								<Button variant="secondary" href="/my">Back to My Sundays</Button>
							{/snippet}
						</EmptyState>
					</Card>
				{:else}
					{#if data.afterToday}
						<p class="after" role="status">
							Today's services are over, so this is the next Sunday.
							{#if recapHref}<a href={recapHref}>Today's recap</a>{/if}
						</p>
					{/if}
					{#if data.picked}
						<p class="after" role="note">
							You're looking ahead. <a href="/my/this-sunday">Back to this Sunday</a>
						</p>
					{:else if data.myNext}
						<p class="after" role="note">
							You're not on this one. You're next on {longDate(data.myNext.date)}
							({data.myNext.roles.map(jobName).join(', ')}).
							<a href="/my/this-sunday?date={data.myNext.date}">See that day</a>
						</p>
					{/if}
					{#if data.specialFirst}
						<p class="after" role="note">
							A special service comes first, on {longDate(data.specialFirst)}.
							<a href="/my/this-sunday">Back to {weekdayOf(data.specialFirst)}'s team</a>
						</p>
					{/if}
					{#if kind.special}
						<div class="special" role="note">
							<p class="sp-words">
								<Icon name="calendar" size={18} stroke={2.3} />
								<strong>Special service{kind.notSunday ? `, ${kind.weekday}` : ''}</strong>
								<span>
									{kind.notSunday
										? data.nextSunday
											? 'Not Sunday worship.'
											: "Not Sunday worship. Sunday's team shows here once this is over."
										: 'Not the usual Sunday services.'}
								</span>
							</p>
							{#if data.nextSunday}
								<span class="sp-go">
									<Button size="lg" href="/my/this-sunday?day=sunday" iconEnd="arrow-right">
										Go to Sunday's team, {shortDay(data.nextSunday)}
									</Button>
								</span>
							{/if}
						</div>
					{/if}
					{#if run}
						<LiveNow {lr} jobs={lr.state.mine} {orderHref} />
					{/if}

					{#if mine.length && !run}
						<!-- The lead: your job, when to be there, and the one thing to do (the checklist). On a
						     phone the docked bar holds the button, so it is not drawn twice. -->
						<section class="lead" aria-labelledby="ts-lead" data-tour="sunday-inspector">
							<p class="lead-k" id="ts-lead">Your job{myJobs.length > 1 ? 's' : ''}</p>
							<ul class="lead-jobs">
								{#each mine as g, gi (g.title + gi)}
									{#each g.members.filter((m) => m.you) as m, i (m.role + i)}
										<li>
											<span class="lead-job"><JobCell job={m.tone} name={m.role} /></span>
											<span class="lead-sub">
												{[serviceName(g.title), time(g.time, g.title), g.room]
													.filter(Boolean)
													.join(', ')}
											</span>
										</li>
									{/each}
								{/each}
							</ul>
							{#if arriveBy || runFor}
								<p class="lead-arrive">
									<Icon name="clock" size={18} stroke={2.3} />
									<span>
										Arrive by
										<strong>{arriveBy ? withAmPm(arriveBy) : withAmPm(callTime(runFor!))}</strong>
									</span>
								</p>
							{/if}
							<!-- The morning's three doors, under 1024px only (the aside holds them beside the page):
							     your checklist, help when something breaks, and the copy that works with no signal.
							     Never in a live run (this card is not drawn then) or once the day is done. -->
							{#if !allDone}
								<ul class="lead-acts" aria-label="On the morning">
									<li>
										<a class="tap" href={checklistHref}>
											<Icon name="check" size={22} stroke={2.3} />
											<span>
												Checklist{#if ticks}<small>{ticks}</small>{/if}
											</span>
										</a>
									</li>
									{#if canHelp}
										<li>
											<a class="tap" href="/my/help">
												<Icon name="alert" size={22} stroke={2.3} />
												<span>Something's wrong?</span>
											</a>
										</li>
									{/if}
									<li>
										<a class="tap" href="/my/next-sunday">
											<Icon name="arrow-down" size={22} stroke={2.3} />
											<span>Save for no signal</span>
										</a>
									</li>
								</ul>
							{/if}
							<div class="lead-check" class:folded={!allDone}>
								{#if ring}
									<Ring
										value={ring.value}
										max={ring.max}
										label="Checklist steps ticked for this Sunday"
										unit="steps ticked"
										size={56}
									/>
								{/if}
								<p class="lead-words">
									<strong>
										{ring && ring.value === ring.max ? 'Checklist done' : 'Your checklist'}
									</strong>
									<span>
										{ring
											? `${ring.value} of ${ring.max} steps ticked`
											: 'The steps for your job, in order.'}
									</span>
								</p>
								<span class="lead-go" class:barred={hasBar}>
									<Button icon="check" href={checklistHref}>Open my checklist</Button>
								</span>
							</div>
							<!-- The way into the order page (cue grid, list, the planner's document) stays in reach
							     for everyone with a job: quiet, under the checklist. -->
							<div class="lead-more">
								<Button variant="secondary" size="sm" icon="list" href={orderHref}>
									{orderLabel}
								</Button>
								{#if cardJob}
									<Button
										variant="secondary"
										size="sm"
										icon={cardJob === 'video' ? 'video' : 'camera'}
										href="/my/shoots/card/{cardJob}"
									>
										My field card
									</Button>
									<!-- A Photo or Video job that day: the Creative Sunday brief (times, who shoots, field
									     cards) is a tap away from the booth page too (flow audit, Creative 11). -->
									<Button variant="secondary" size="sm" icon="doc" href={briefHref}>
										Creative brief
									</Button>
								{/if}
								{#if data.mineId && !allDone}
									<Button
										variant="quiet"
										size="sm"
										href="/my/cant-make-it?id={encodeURIComponent(data.mineId)}"
									>
										I can't make it
									</Button>
								{/if}
							</div>
						</section>
					{/if}

					{#if data.worship && !run}
						<!-- This week's documents, near the top for everyone: the planner's own files. -->
						<div class="docs">
							{#if sundayLabel}<p class="docs-for">For {sundayLabel}</p>{/if}
							<WorshipDocs week={data.worship} {orderHref} />
						</div>
					{/if}

					{#if !run}
						{#each data.jobGuides ?? [] as g (g.key)}
							<JobGuide guide={g} several={(data.jobGuides ?? []).length > 1} />
						{/each}
						{#if data.band?.length}<BandSetlist days={data.band} />{/if}
					{/if}

					{#if runFor && !run}
						<section class="run" aria-label="Run of service for this Sunday">
							<p class="run-h">
								<Icon name="clock" size={18} stroke={2.3} />
								<strong>{mine.length ? 'Your run' : 'Run of service'}</strong>
								<span>Arrive by {withAmPm(callTime(runFor))}</span>
							</p>
							<div class="run-tl"><RunTimeline run={runFor} tone={runFor.tone} compact /></div>
						</section>
					{/if}

					{#if lr.state.booth && data.boothSoon}<BoothReady lamps={lr.state.booth} />{/if}

					{#if hereToday}
						<HereButton
							here={hereToday}
							full={false}
							formId="here-form"
							phone={hasBar ? 'done' : 'show'}
							bind:busy={hereBusy}
						/>
					{/if}

					<h2 class="under"><Icon name="team" size={18} stroke={2.3} />Who's on</h2>
					<div
						class="boards"
						class:compact={kind.special}
						style:--bc={boards.map((b) => 'minmax(16rem, ' + boardColumns(b) + 'fr)').join(' ')}
					>
						{#each t.rows as row (row.id)}
							{#each row.groups as g (g.title)}
								{@const title = row.special && t.rows.length > 1 ? row.note || g.title : g.title}
								<ServiceBoard
									{title}
									time={time(g.time, row.special ? title : '')}
									room={g.room}
									kind={g.kind}
									members={g.members}
									lit={litRoles(row.id, g.title)}
									day={dayOf(row.id, g.service)}
									busy={lr.busy}
									onstation={(step) => lr.say(step, { service: g.service })}
									docked={hasBar}
								/>
							{/each}
						{/each}
					</div>

					{#if lr.message && !run}<p class="oops" role="alert">{lr.message}</p>{/if}

					<!-- The schedule strip is Sunday's order: under a concert on another day it would read as
					     the concert's, so it stays off (the inspector keeps "Sunday's order"). -->
					{#if !kind.special && stripService}
						<ScheduleStrip
							service={stripService}
							order={data.usual[stripService]}
							{weekIn}
							href={orderHref}
						/>
					{/if}
				{/if}
			</div>
			{#if run}
				<LiveDock {lr} />
			{/if}
		</div>

		{#snippet aside()}
			{#if t.date}
				<div class="insp">
					{#if mine.length && run}
						<section class="blk">
							<h2 class="yp"><Icon name="user" size={18} stroke={2.3} />Your part</h2>
							<ul class="pa-list yp">
								{#each mine as g, gi (g.title + gi)}
									{#each g.members.filter((m) => m.you) as m, i (m.role + i)}
										<li>
											<JobCell job={m.tone} name={m.role} />
											<span class="pa-sub">
												{[serviceName(g.title), time(g.time, g.title), g.room]
													.filter(Boolean)
													.join(', ')}
											</span>
										</li>
									{/each}
								{/each}
							</ul>
							{#if ring}
								<div class="pa-row">
									<Ring
										value={ring.value}
										max={ring.max}
										label="Checklist steps ticked for this Sunday"
										unit="steps ticked"
										size={56}
									/>
									<p class="pa-words">
										<strong>
											{ring.value === ring.max ? 'Checklist done' : 'Your checklist'}
										</strong>
										<span>{ring.value} of {ring.max} steps ticked</span>
									</p>
								</div>
							{/if}
							<div class="acts pa-beside-only">
								<Button variant="secondary" full icon="check" href={checklistHref}>
									Open my checklist
								</Button>
								{#if cardJob}
									<Button
										variant="secondary"
										full
										icon={cardJob === 'video' ? 'video' : 'camera'}
										href="/my/shoots/card/{cardJob}"
									>
										My field card
									</Button>
									<!-- A Photo or Video job that day: the Creative Sunday brief (times, who shoots, field
									     cards) is a tap away from the booth page too (flow audit, Creative 11). -->
									<Button variant="secondary" full icon="doc" href={briefHref}>
										Creative brief
									</Button>
								{/if}
								<Button variant="secondary" full icon="list" href={orderHref}>
									{orderLabel}
								</Button>
								{#if data.mineId && !allDone}
									<Button
										variant="quiet"
										full
										href="/my/cant-make-it?id={encodeURIComponent(data.mineId)}"
									>
										I can't make it
									</Button>
								{/if}
							</div>
							{#if beside.length}
								<p class="pa-with with">With you</p>
								<ul class="pa-list with">
									{#each beside as m, i (m.role + m.g.title + i)}
										<li class="pa-who">
											<Avatar name={m.name} size={32} />
											<span>{m.name}</span>
											<span class="pa-sub">{jobName(m.role)}</span>
										</li>
									{/each}
								</ul>
							{/if}
						</section>
					{:else if mine.length}
						{#if beside.length}
							<section class="blk">
								<h2><Icon name="team" size={18} stroke={2.3} />With you</h2>
								<ul class="pa-list with">
									{#each beside as m, i (m.role + m.g.title + i)}
										<li class="pa-who">
											<Avatar name={m.name} size={32} />
											<span>{m.name}</span>
											<span class="pa-sub">{jobName(m.role)}</span>
										</li>
									{/each}
								</ul>
							</section>
						{/if}
					{:else}
						<section class="blk pa-beside-only">
							<h2>
								<Icon name="list" size={18} stroke={2.3} />{sundayLabel
									? `For ${sundayLabel}`
									: 'For this Sunday'}
							</h2>
							<div class="acts">
								<Button variant="secondary" full icon="list" href={orderHref}>
									{orderLabel}
								</Button>
							</div>
						</section>
					{/if}

					{#if data.crew?.length}
						<!-- Team chat step 3: this Sunday's crew rooms, only while teamChat is on. -->
						<section class="blk">
							<h2><Icon name="chat" size={18} stroke={2.3} />Crew chat</h2>
							<div class="acts">
								{#each data.crew as c (c.id)}
									<Button variant="secondary" full icon="chat" href={roomHref(c.id)}>
										{serviceName(c.service)} crew{c.phase === 'over' ? ', read only' : ''}
									</Button>
								{/each}
							</div>
						</section>
					{/if}

					{#if data.help?.length}
						<section class="blk help">
							<HelpLinks links={data.help} id="help-sunday" title="More help" />
						</section>
					{/if}

					{#each t.rows as row (row.id)}
						{#if row.learning || row.standby || row.awayCount}
							<section class="blk">
								<h2><Icon name="team" size={18} stroke={2.3} />Also this week</h2>
								<ul class="pa-list">
									{#if row.learning}
										<li class="pa-who">
											<Avatar name={row.learning} size={32} />
											<span>{label(row.learning)}</span>
											<Badge tone="info">Learning</Badge>
										</li>
									{/if}
									{#if row.standby}
										<li class="pa-who">
											<Avatar name={row.standby} size={32} />
											<span>{label(row.standby)}</span>
											<Badge>On standby</Badge>
										</li>
									{/if}
									{#if row.away.length}
										<li><span class="pa-sub">Away this week: {row.away.join(', ')}</span></li>
									{:else if row.awayCount}
										<li><span class="pa-sub">{row.awayCount} away this week</span></li>
									{/if}
								</ul>
							</section>
						{/if}
					{/each}

					<section class="blk">
						<div class="acts">
							<Button variant="quiet" full icon="team" href="/my/next-sunday">
								Next Sunday, for no signal
							</Button>
						</div>
					</section>

					{#if data.worship && run}
						<section class="blk">
							{#if sundayLabel && mine.length}
								<h2><Icon name="list" size={18} stroke={2.3} />For {sundayLabel}</h2>
							{/if}
							<WorshipDocs week={data.worship} {orderHref} bare />
						</section>
					{/if}

					{#if data.mineId}
						<p class="foot">Can't come? The leaders sort it out.</p>
					{/if}
					<div class="fade" aria-hidden="true"></div>
				</div>
			{/if}
		{/snippet}
	</PageAside>
</div>

{#if bar}
	<ActionBar
		size="xl"
		desktop="hide"
		label="Your next step"
		primary={bar.primary}
		secondary={bar.secondary}
		tone={bar.quiet ? 'secondary' : 'primary'}
	/>
{/if}

<style>
	/* Live on a phone: the Now panel says which service is live, so the header's status line
	   gives its height to "On now". */
	@media (max-width: 719.98px) {
		.livehead :global(.status) {
			display: none;
		}
	}
	/* The docked bar carries the checklist under 1024px: not twice. */
	@media (max-width: 1023.98px) {
		.barred {
			display: none;
		}
	}
	.ts {
		padding-bottom: var(--gutter);
	}
	/* Off the air the frame is invisible: the page flows as before. Live, it is a column that ends
	   above the tab bar (height from `fitFrame`): the content scrolls in it and the control strip is
	   its last row, so the strip never covers a tile. */
	.frame,
	.fscroll {
		display: contents;
	}
	.frame.live {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		height: var(--fit-h, auto);
		min-height: 0;
	}
	.frame.live .fscroll {
		display: flex;
		flex-direction: column;
		flex: 1 1 0;
		gap: var(--gutter);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		/* Room for focus rings and shadows at the scroller's edge. */
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
	}
	.after {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.after a {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	/* A special service: one plain line over the boards, in the Traditional service colour beside
	   the words, so a concert on a Saturday never reads as Sunday's team. */
	.special {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: inset 4px 0 0 var(--svcT);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.special strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.sp-words {
		display: flex;
		flex: 1 1 18rem;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0;
	}
	/* The way on to Sunday: the one lead control on a special service's page. */
	.sp-go {
		display: contents;
	}
	@media (max-width: 639.98px) {
		.sp-go {
			display: block;
			flex: 1 1 100%;
		}
		.sp-go :global(.btn) {
			width: 100%;
		}
	}
	.oops {
		margin: 0;
		color: var(--warn);
		font-weight: var(--w-bold);
	}
	/* The lead card: the one lifted surface on the page. Your job in words beside its colour,
	   when to be there, then the checklist with its one button. */
	.lead {
		display: grid;
		gap: var(--s-4);
		padding: var(--s-5) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--elev-lifted);
	}
	@media (min-width: 720px) {
		.lead {
			padding: var(--s-6);
		}
	}
	.lead-k {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
	}
	.lead-jobs {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lead-jobs li {
		display: grid;
		gap: var(--s-1);
	}
	.lead-job {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.lead-sub {
		color: var(--ink2);
	}
	.lead-arrive {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
	}
	.lead-arrive strong {
		color: var(--ink);
	}
	/* The morning's three doors: equal tiles, icon over the words, phone and tablet only. */
	.lead-acts {
		display: grid;
		grid-template-columns: repeat(
			auto-fit,
			minmax(min(100%, 5.5rem), 1fr)
		); /* raw-ok: tile floor, three fit at 320px */
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (min-width: 1024px) {
		.lead-acts {
			display: none;
		}
	}
	.lead-acts a {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: var(--s-1);
		height: 100%;
		min-height: calc(var(--tap) * 1.75);
		padding: var(--s-2);
		border: 1px solid var(--bd);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-align: center;
		text-decoration: none;
	}
	.lead-acts a span {
		display: grid;
	}
	.lead-acts small {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
	.lead-acts a:hover {
		background: var(--sf);
	}
	.lead-check {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	/* Under 1024px the row of three carries the checklist and its count: the block is not drawn twice. */
	@media (max-width: 1023.98px) {
		.lead-check.folded {
			display: none;
		}
	}
	.lead-words {
		display: grid;
		flex: 1 1 12rem;
		gap: var(--s-1);
		margin: 0;
		line-height: var(--lh-snug);
	}
	.lead-words span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lead-more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.docs {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.docs-for {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* Everything from here down is the quieter half of the page. */
	.under {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	/* The run of service sits on the page itself, not a card of its own (2026-12-03 layout pass):
	   the service boards under it are the screen's surfaces. */
	.run {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-5);
		padding: var(--s-1) 0;
	}
	.run-h {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.run-h strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.run-tl {
		flex: 1 1 18rem;
		min-width: 0;
	}
	/* Boards side by side, widths in proportion to their columns (--bc: 1fr 2fr), every board two
	   tile rows so they end level. Stacked below 40rem of page width. */
	.boards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: stretch;
	}
	@container pa (min-width: 40rem) {
		.boards {
			grid-template-columns: var(--bc);
		}
		/* A special service usually has one or two stations: boards at their own size, side by side,
		   instead of one tile stretched over the whole window. */
		.boards.compact {
			flex: 0 0 auto;
			grid-template-columns: repeat(auto-fill, minmax(16rem, 26rem));
		}
	}
	@media (min-width: 1024px) {
		.boards.compact {
			flex: 0 0 auto;
		}
	}
	/* One inspector surface, blocks divided by hairlines. */
	.insp {
		display: flex;
		flex-direction: column;
		padding: var(--s-1) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.blk {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-5) 0;
	}
	/* PageAside shows a beside-only block with `display: revert`, so it is a plain block, not a grid,
	   and the gap above never applies: space its children the same way here. */
	.blk.pa-beside-only > :global(* + *) {
		margin-top: var(--s-3);
	}
	.blk + .blk {
		border-top: 1px solid var(--ln);
	}
	/* Folded, a first block that only shows beside is hidden: the next one opens the surface and
	   takes no hairline above it. Beside, the hairline is back. */
	.blk.pa-beside-only:first-child + .blk {
		border-top: 0;
	}
	@container pa (min-width: 62rem) {
		:global(.pa:not(.compact)) .blk.pa-beside-only:first-child + .blk {
			border-top: 1px solid var(--ln);
		}
	}
	.blk h2 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.acts {
		display: grid;
		gap: var(--s-2);
	}
	.foot {
		margin: 0;
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	/* On a phone your tile already says "Yours" and where: the repeat of it is left out, which keeps
	   the page short enough to scan (the schedule tiles and "With you" stay in). */
	@container pa (max-width: 40rem) {
		.yp,
		.blk h2.yp,
		.foot {
			display: none;
		}
	}
	/* On a phone "With you" is one wrapping row of names instead of a column. */
	@container pa (max-width: 40rem) {
		.pa-list.with {
			display: flex;
			flex-wrap: wrap;
			gap: var(--s-2) var(--s-4);
		}
	}
	.fade {
		position: sticky;
		bottom: 0;
		height: 1.25rem;
		margin-bottom: calc(-1 * var(--s-4));
		background: linear-gradient(transparent, var(--sf));
		pointer-events: none;
	}
	.blk :global(.pa-list) {
		margin: 0;
	}
</style>
