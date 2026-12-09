<script lang="ts">
	import { dashBuild } from '#lib/dash-build.js';
	import LastSunday from '#lib/components/recap/LastSunday.svelte';
	// Coordinator overview, "needs you first" (docs/DESIGN.md "Coordinator overview"): the
	// queue (the lead: one row per piece of work, each decided in a sheet or the pane beside the
	// list), four lamps (the next Sunday's coverage and who has confirmed live there, said once),
	// then the open jobs on later Sundays that have no queue row of their own, beside the slim
	// first-week widget, then the numbers. Phones keep the source order, so the queue is the
	// first screen. One open job is one row on this page, in the queue or under Later Sundays,
	// never both.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { invalidate, snapshot } from '$app/navigation';
	import { syncCheck, syncWords } from '#lib/sync-words.js';
	import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
	import { adminQueue, forDesk, queueInputFrom } from '#lib/admin-queue.js';
	import { adminLive } from '#lib/live-context.js';
	import Icon from '#lib/components/Icon.svelte';
	import PrayerBand from '#lib/components/faith/PrayerBand.svelte';
	import { officeAtNow } from '#lib/faith/pray-now.js';
	import { can } from '#lib/capabilities.js';
	import { appear, leave, listFlip, reveal, vtName } from '#lib/motion.js';
	import {
		ActionButton,
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		KpiStrip,
		ProgressBar,
		Sheet
	} from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import GapCover from '#lib/components/admin/GapCover.svelte';
	import ArrivalsCard from '#lib/components/admin/ArrivalsCard.svelte';
	import ConfirmCard from '#lib/components/admin/ConfirmCard.svelte';
	import CoverageStrip from '#lib/components/admin/CoverageStrip.svelte';
	import Fold from '#lib/components/admin/Fold.svelte';
	import SystemsStrip from '#lib/components/admin/SystemsStrip.svelte';
	import { systemLamps } from '#lib/console-systems.js';
	import JoinLink, { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import NeedsYou from '#lib/components/admin/NeedsYou.svelte';
	import CoordinatorWeekCard from '#lib/components/tours/CoordinatorWeekCard.svelte';
	import SignInCard from '#lib/components/admin/SignInCard.svelte';
	import SignOffRow from '#lib/components/admin/SignOffRow.svelte';
	import AvOverlap from '#lib/components/admin/AvOverlap.svelte';
	import { overlapFigure } from '#lib/av-check-words.js';
	import AdminHeader from './AdminHeader.svelte';
	import GapAsk from './GapAsk.svelte';
	import { dateParts, fmtAgo, fmtDay, fmtStamp } from './format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Builds in on the first visit this session (DESIGN.md "Dashboards build in").
	dashBuild();

	let hello = $state('Hello');
	onMount(() => {
		const h = new Date().getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
	});
	const now = Date.now();
	// The office link opens a team page, so only people who can enter the team area see the row.
	const prayToday = $derived(
		can(page.data.myRoles ?? [], 'team.enter') ? officeAtNow(new Date(now)) : null
	);

	// The queue: one row per piece of work, most urgent first.
	const live = adminLive();
	const syncTimes = $derived({ checkedAt: data.checkedAt, changedAt: data.syncedAt });
	const check = $derived(syncCheck(syncTimes, data.loadedAt));
	// A check that finds nothing new sends no live message, so the page asks again itself.
	onMount(() => {
		const again = setInterval(() => void invalidate('rota:data'), 5 * 60_000);
		return () => clearInterval(again);
	});
	// The AV desk: Creative rows (shoots, clips) are on the Creative Today (admin-queue.ts QUEUE_DESK).
	const queue = $derived(
		forDesk(
			adminQueue(
				queueInputFrom(data, {
					enquiries: data.enquiries,
					day: fmtDay,
					sync: live?.status === 'offline' ? 'offline' : check === 'unchecked' ? 'ok' : check,
					now
				})
			),
			'av'
		)
	);
	// Open jobs with a queue row of their own are decided there; this card keeps the rest.
	const queued = $derived(new Set(queue.map((q) => q.gap).filter(Boolean)));
	const laterWeeks = $derived(
		data.weeks
			.map((w) => ({ ...w, slots: w.slots.filter((s) => !queued.has(`${s.id}:${s.slot}`)) }))
			.filter((w) => w.slots.length > 0)
	);
	const gapCount = $derived(laterWeeks.reduce((n, w) => n + w.slots.length, 0));
	const hasDetail = $derived(gapCount > 0);
	// The to-do column: left out when there is nothing in it, so the side cards take the width.
	const hasMain = $derived(hasDetail || !!data.served?.team.length);

	// A later Sunday's open job opens its cover list in one sheet (from the right on a desktop).
	let gapKey = $state<string | null>(null);
	let gapSheet = $state(false);
	let gapActions = $state<Action[]>([]);
	const gapOpen = $derived(
		data.weeks.flatMap((w) => w.slots).find((s) => `${s.id}:${s.slot}` === gapKey) ?? null
	);
	function openGap(key: string) {
		gapKey = key;
		gapSheet = true;
	}
	$effect(() => {
		if (gapSheet && !gapOpen) gapSheet = false;
	});

	// Back from the Schedule or a board: the filter and the open row are as they were.
	let needs = $state<ReturnType<typeof NeedsYou>>();
	type Kept = ReturnType<NonNullable<typeof needs>['capture']>;
	snapshot<Kept | undefined>({
		capture: () => needs?.capture(),
		restore: (s) => needs?.restore(s)
	});

	// The next service day at a glance.
	const next = $derived(data.weekStats.find((w) => w.date === data.confirmCard.date) ?? null);
	// The systems strip: sync, next Sunday's coverage, confirmations, the daily backup.
	// The sync state is already a Needs-you row while it is a problem: not shown twice.
	const allLamps = $derived(
		systemLamps({
			sync: check !== 'empty' && live?.status === 'offline' ? 'offline' : check,
			syncedWords: syncWords(syncTimes, data.loadedAt),
			next,
			day: next ? fmtDay(next.date) : '',
			confirm: data.confirmCard.date
				? {
						confirmed: data.confirmCard.confirmed.length,
						notYet: data.confirmCard.notYet.length,
						cant: data.confirmCard.cant.length
					}
				: null,
			backup: data.backup,
			now: new Date(now)
		})
	);
	// The confirmations lamp opens "Who has confirmed" in place (no card of its own to jump to),
	// so it carries no link.
	const lamps = $derived(
		(queue.some((q) => q.key === 'sync') ? allLamps.filter((l) => l.key !== 'sync') : allLamps).map(
			(l) => (l.key === 'confirm' ? { ...l, href: null } : l)
		)
	);

	const shortDay = (iso: string) => {
		const p = dateParts(iso);
		return `${p.month} ${p.day}`;
	};
	const needed = $derived(data.jobStats.reduce((n, j) => n + j.needed, 0));
	const filled = $derived(data.jobStats.reduce((n, j) => n + j.filled, 0));
	const filledPct = $derived(needed ? Math.round((filled / needed) * 100) : 100);
	// With no Sundays in the copy there is nothing to call filled: say so instead of "100%".
	const filledWords = $derived(needed ? `${filledPct}% filled` : 'none yet');
	const worst = $derived(
		data.weekStats.reduce<(typeof data.weekStats)[number] | null>(
			(a, w) => (w.open > (a?.open ?? 0) ? w : a),
			null
		)
	);
	const trainMax = $derived(
		Math.max(data.onRotaCount, ...data.trainStats.map((t) => t.trained + t.learning))
	);
	const trainedHint = $derived(data.trainStats.map((t) => `${t.job} ${t.trained}`).join(', '));
	// The changes log: an empty job cell means someone is needed; an empty note is just empty.
	const isNote = (job: string) => /note|standby|learning|away/i.test(job);
	const shownValue = (v: string, job: string) => (v ? v : isNote(job) ? 'blank' : 'Needed');
	// Live rows carry the Sunday as a timestamp ("2027-01-10T12:00:00.000Z").
	const logDay = (d: string) => fmtDay(/^\d{4}-\d{2}-\d{2}T/.test(d) ? d.slice(0, 10) : d);

	// The lead stays short: the soonest Sundays with gaps, the rest one tap away.
	const WEEKS_SHOWN = 2;
	let allWeeks = $state(false);
	const moreWeeks = $derived(
		laterWeeks.length > WEEKS_SHOWN + 1 ? laterWeeks.length - WEEKS_SHOWN : 0
	);
	const weeks = $derived(allWeeks || !moreWeeks ? laterWeeks : laterWeeks.slice(0, WEEKS_SHOWN));
</script>

<!-- On a phone the hero comes first: no lede, and "Copy join link" sits behind the title row's
     More (PageHeader `phoneMenu`), never on a row of its own. -->
<AdminHeader
	title="{hello}, {data.rota}"
	phoneLede={false}
	phoneMenu={[
		{ label: 'Copy join link', onselect: () => copyJoinLink(page.data.settings.joinFormUrl) }
	]}
>
	{#snippet actions()}
		<JoinLink />
	{/snippet}
</AdminHeader>

{#snippet whoConfirmed()}
	<ConfirmCard card={data.confirmCard} day={fmtDay(data.confirmCard.date ?? '')} />
{/snippet}

<!-- Source order is the priority order, and each card answers one question once (docs/DESIGN.md
     "Coordinator overview"): what needs you (the lead), is everything working (four lamps; the
     confirmations lamp opens who has confirmed), the rest of the to-do work beside the slim
     first-week widget and recent changes, then the numbers under their own heading. -->
<div class="dash today">
	<NeedsYou
		bind:this={needs}
		class="s-12"
		items={queue}
		weeks={data.weeks}
		offers={data.offers}
		swaps={data.swaps}
		faults={data.faults}
		chatReports={data.chatReports}
		enquiries={data.enquiries}
		canEdit={data.canEdit}
		canApprove={data.canApprove}
		inTurn={data.inTurn}
		{now}
	/>
	{#if data.canEdit}
		<SignOffRow class="s-12" picks={data.signOffPicks} />
	{/if}
	<SystemsStrip
		class="s-12"
		rows
		{lamps}
		coverTour="admin-next-up"
		confirmTour="who-confirmed"
		details={data.confirmCard.date ? { confirm: whoConfirmed } : {}}
	/>
	<div class="s-12 today-cols" class:solo={!hasMain}>
		{#if hasMain}
			<div class="stack">
				{#if hasDetail}
					<Card
						tour="cover-gaps"
						sem="cover"
						title="Later Sundays"
						titleId="later"
						figure="{gapCount} open {gapCount === 1 ? 'job' : 'jobs'}"
						figureTone="warn"
						pad="flush"
					>
						<ul class="ui-list" aria-labelledby="later">
							{#each weeks as w, i (w.date)}
								{@const d = dateParts(w.date)}
								<li class="att" use:reveal={{ index: i }} animate:listFlip in:appear out:leave>
									<span
										class="adm-date warn"
										style:view-transition-name={vtName('week', w.date)}
										aria-hidden="true"
									>
										<small>{d.month}</small><strong>{d.day}</strong>
									</span>
									<div class="body">
										<div class="head">
											<h3>
												{fmtDay(w.date)}: {w.slots.length}
												{w.slots.length === 1 ? 'open slot' : 'open slots'}
												{#if w.slots.some((s) => s.special)}<Badge tone="info">
														Special service
													</Badge>{/if}
											</h3>
											<Button size="sm" variant="quiet" href="/admin/schedule#week-{w.date}">
												Fill<span class="visually-hidden"> {fmtDay(w.date)} in the Schedule</span>
											</Button>
										</div>
										<ul class="ui-list jobs">
											{#each w.slots as s (`${s.id}:${s.slot}`)}
												<GapAsk {s} {now} onopen={() => openGap(`${s.id}:${s.slot}`)} />
											{/each}
										</ul>
									</div>
								</li>
							{/each}
							{#if moreWeeks}
								<li class="more">
									<Button
										size="sm"
										variant="quiet"
										aria-expanded={allWeeks}
										onclick={() => (allWeeks = !allWeeks)}
									>
										{allWeeks ? 'Show fewer Sundays' : `Show ${moreWeeks} more Sundays with gaps`}
									</Button>
								</li>
							{/if}
						</ul>
					</Card>
				{/if}

				{#if data.served?.team.length}
					<Fold title="Served {fmtDay(data.served.date)}" figure="{data.served.team.length} people">
						<LastSunday date={data.served.date} team={data.served.team} />
					</Fold>
				{/if}
			</div>
		{/if}
		<div class="stack side">
			{#if data.week}
				<!-- The slim first-week widget: the next step, the rest folded. -->
				<CoordinatorWeekCard week={data.week} />
			{/if}

			{#if data.arrivals}
				<Fold
					title="Here at the booth"
					figure="{data.arrivals.checkedIn} of {data.arrivals.expected}"
				>
					<ArrivalsCard board={data.arrivals} day={fmtDay(data.arrivals.date)} />
				</Fold>
			{/if}

			<Fold title="Recent changes" figure={data.changes.length ? 'See all' : 'none yet'}>
				<Card
					sem="changes"
					title="Recent changes"
					figure={data.changes.length ? undefined : 'none yet'}
					link={data.changes.length ? { href: '/admin/logs', label: 'See all' } : undefined}
					pad="flush"
				>
					{#if data.changes.length === 0}
						<p class="quiet pad">Changes to the Schedule show up here as they happen.</p>
					{:else}
						<ul class="ui-list">
							{#each data.changes.slice(0, 3) as c, i (i)}
								<ListRow
									title="{c.job || 'A job'}, {logDay(c.date ?? '')}"
									meta="{shownValue(c.was, c.job ?? '')} to {shownValue(c.now, c.job ?? '')}{c.by
										? `, by ${c.by}`
										: ''}{c.when ? `. ${fmtAgo(c.when, now)}` : ''}"
								/>
							{/each}
						</ul>
					{/if}
				</Card>
			</Fold>

			<!-- The Schedule check (step A3, docs/REFERENCE.md "AV rota in the hub"): the Sheet and the
			     hub's AV tables, and how long they have agreed. Read only. -->
			<Fold title="Sheet and hub" figure={overlapFigure(data.avOverlap, now)}>
				<AvOverlap
					overlap={data.avOverlap}
					signIn={data.avSignIn}
					stamp={fmtStamp}
					ago={(iso) => fmtAgo(iso, now)}
					{now}
				/>
			</Fold>

			<!-- The church season and the office the clock is in: one calm row, the same band as home.
			     It reads only the clock and the church year (no volunteer data) and writes nothing. -->
			{#if prayToday}
				<PrayerBand view={prayToday} slim tour="admin-pray" />
			{/if}
		</div>
	</div>

	<Fold
		tour="team-numbers"
		class="s-12"
		title="How the team is doing"
		figure={needed ? `${data.openCount} open, ${filledWords}` : 'nothing yet'}
	>
		<div class="dash nums">
			<h2 class="band s-12 nums-head">How the team is doing</h2>

			<KpiStrip
				class="s-12"
				label="This rota at a glance"
				items={[
					{
						label: 'Open slots',
						sem: 'kpi-open',
						value: data.openCount,
						tone: data.openCount > 0 ? 'warn' : needed ? 'ok' : undefined,
						hint:
							data.openCount > 0
								? `Next 8 weeks, on ${data.weeks.length} ${data.weeks.length === 1 ? 'Sunday' : 'Sundays'}`
								: needed
									? 'All filled for 8 weeks'
									: 'No Sundays in the rota copy yet'
					},
					{
						label: 'People on the rota',
						sem: 'kpi-people',
						value: data.onRotaCount,
						tone: 'sky',
						hint: 'From the Roster tab'
					},
					{
						label: 'Signed in this month',
						sem: 'kpi-signed-in',
						value: data.signedInThisMonth,
						tone: 'ok',
						hint: `${data.signedIn} ${data.signedIn === 1 ? 'person has' : 'people have'} ever signed in`
					},
					{
						label: 'Trained on a job',
						sem: 'kpi-trained',
						value: data.trainedCount,
						hint: trainedHint
					}
				]}
			/>

			<Card
				class="s-8 m-12"
				sem="coverage"
				title="Jobs filled each Sunday"
				figure={filledWords}
				figureTone={needed && filledPct === 100 ? 'ok' : 'default'}
			>
				{#if data.weekStats.length === 0}
					<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
						They show up here after the next sync from the Sheet.
					</EmptyState>
				{:else}
					<CoverageStrip weeks={data.weekStats} day={shortDay} />
					<p class="quiet">
						{#if worst}
							Striped means still open. Most on {fmtDay(worst.date)}: {worst.open} of {worst.needed}.
						{:else}
							Every job is filled for the next eight weeks.
						{/if}
					</p>
				{/if}
			</Card>

			<Card
				class="s-4 m-12"
				sem="by-job"
				title="Coverage by job"
				figure={needed ? `${filled} of ${needed}` : 'none yet'}
			>
				<div class="bars">
					{#each data.jobStats as j (j.job)}
						<ProgressBar
							value={j.filled}
							max={j.needed}
							label={j.job}
							unit="filled"
							tone={j.tone}
							status={!j.needed
								? undefined
								: j.filled >= j.needed
									? 'Full'
									: `${j.needed - j.filled} open`}
							statusTone={j.filled >= j.needed ? 'ok' : 'warn'}
						/>
					{/each}
				</div>
			</Card>

			<Card
				class="s-8 m-12"
				sem="training-by-job"
				title="Training by job"
				figure="{data.trainedCount} trained"
			>
				<div class="bars">
					{#each data.trainStats as t (t.job)}
						<ProgressBar
							value={t.trained}
							max={trainMax}
							label={t.job}
							unit={t.learning > 0 ? `trained, and ${t.learning} learning` : 'trained'}
							tone={t.tone}
						/>
					{/each}
				</div>
			</Card>

			<SignInCard
				class="s-4 m-12"
				signedIn={data.signedIn}
				onRota={data.onRotaCount}
				thisMonth={data.signedInThisMonth}
				recent={data.signIns.slice(0, 2)}
				ago={(iso) => fmtAgo(iso, now)}
			/>
		</div>
	</Fold>
</div>

<Sheet
	bind:open={gapSheet}
	side="right"
	title={gapOpen
		? `${SLOT_INFO[gapOpen.slot].job}, ${serviceWords(SLOT_INFO[gapOpen.slot].service)}`
		: 'Open job'}
	subtitle={gapOpen ? fmtDay(gapOpen.date) : undefined}
	closeLabel="Close"
>
	{#if gapOpen}
		{#key gapKey}
			<GapCover
				gap={gapOpen}
				canEdit={data.canEdit}
				inTurn={data.inTurn}
				{now}
				offers={data.offers.filter((o) => o.serviceId === gapOpen.id && o.slot === gapOpen.slot)}
				showJob={false}
				lead
				sheet
				bind:actions={gapActions}
				ondone={(what) => what !== 'changed' && (gapSheet = false)}
			/>
		{/key}
	{/if}
	{#snippet footer()}
		{#each gapActions as a, i (a.label)}
			<ActionButton action={a} variant={i === 0 ? 'primary' : 'secondary'} />
		{/each}
	{/snippet}
</Sheet>

<style>
	.jobs {
		margin-inline: calc(var(--card-pad) * -1);
	}
	/* The fold's bar already says it on a phone. */
	@media (max-width: 1023.98px) {
		.nums-head {
			display: none;
		}
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	.quiet.pad {
		padding: var(--s-5);
	}
	.bars,
	.att .body {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.bars {
		gap: var(--s-4);
	}
	.more {
		padding: var(--s-2) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.att {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3) var(--s-4);
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	/* Phones: the heading already names the day, so the date tile goes. */
	.att > .adm-date {
		display: none;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.att h3 {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-md);
	}
	@media (min-width: 640px) {
		.att {
			grid-template-columns: auto minmax(0, 1fr);
			padding: var(--s-4) var(--s-5);
		}
		.att > .adm-date {
			display: grid;
		}
	}
</style>
