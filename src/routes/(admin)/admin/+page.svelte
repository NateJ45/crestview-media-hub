<script lang="ts">
	import { dashBuild } from '#lib/dash-build.js';
	import LastSunday from '#lib/components/recap/LastSunday.svelte';
	// Coordinator overview, "needs you first" (docs/DESIGN.md "Coordinator overview"): the
	// queue (the lead; the soonest Sunday's gaps open in it), four lamps (the next Sunday's
	// coverage and who has confirmed live there, said once), then cover and gaps for later
	// Sundays beside the slim first-week widget, then the numbers. Phones keep the source
	// order, so the queue is the first screen.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { syncCheck, syncWords } from '#lib/sync-words.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
	import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
	import { adminLive } from '#lib/live-context.js';
	import Icon from '#lib/components/Icon.svelte';
	import { appear, leave, listFlip, reveal, vtName } from '#lib/motion.js';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		KpiStrip,
		ProgressBar
	} from '#lib/components/ui/index.js';
	import ArrivalsCard from '#lib/components/admin/ArrivalsCard.svelte';
	import ConfirmCard from '#lib/components/admin/ConfirmCard.svelte';
	import CoverageStrip from '#lib/components/admin/CoverageStrip.svelte';
	import Fold from '#lib/components/admin/Fold.svelte';
	import SystemsStrip from '#lib/components/admin/SystemsStrip.svelte';
	import { systemLamps } from '#lib/console-systems.js';
	import JoinLink from '#lib/components/admin/JoinLink.svelte';
	import NeedsYou from '#lib/components/admin/NeedsYou.svelte';
	import CoordinatorWeekCard from '#lib/components/tours/CoordinatorWeekCard.svelte';
	import OfferRow from '#lib/components/admin/OfferRow.svelte';
	import SignInCard from '#lib/components/admin/SignInCard.svelte';
	import SwapCard from '#lib/components/admin/SwapCard.svelte';
	import AdminHeader from './AdminHeader.svelte';
	import GapAsk from './GapAsk.svelte';
	import { dateParts, fmtAgo, fmtDay } from './format.js';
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

	// People who said they can't make it, unless the gap list below already says so.
	const cants = $derived(
		data.confirmCard.cant.filter(
			(p) =>
				!data.weeks.some(
					(w) =>
						w.date === data.confirmCard.date &&
						w.slots.some((s) => s.slot === p.slot && s.decline?.person === p.person)
				)
		)
	);
	// "Answered" only moves the enquiry in D1, so the row leaves at once and comes back with an
	// error toast if the hub refuses.
	let answered = $state<string[]>([]);
	const enquiries = $derived(data.enquiries.filter((e) => !answered.includes(e.id)));
	function answer(id: string) {
		answered = [...answered, id];
		return () => (answered = answered.filter((x) => x !== id));
	}
	// The soonest Sunday's gaps open in place in Needs you, so this card keeps the later ones.
	const laterWeeks = $derived(data.weeks.slice(1));
	const gapCount = $derived(laterWeeks.reduce((n, w) => n + w.slots.length, 0));
	// Open offers count; ones filled another way show for a week but ask nothing of anyone.
	const openOffers = $derived(data.offers.filter((o) => o.status === 'open').length);
	const attention = $derived(cants.length + gapCount + openOffers + enquiries.length);
	const hasDetail = $derived(attention > 0 || data.offers.length > 0);
	// The to-do column: left out when there is nothing in it, so the side cards take the width.
	const hasMain = $derived(hasDetail || data.swaps.length > 0 || !!data.served?.team.length);

	// The queue: the same numbers as the cards below, one line each, most urgent first.
	const live = adminLive();
	const syncTimes = $derived({ checkedAt: data.checkedAt, changedAt: data.syncedAt });
	const check = $derived(syncCheck(syncTimes, data.loadedAt));
	// A check that finds nothing new sends no live message, so the page asks again itself.
	onMount(() => {
		const again = setInterval(() => void invalidate('rota:data'), 5 * 60_000);
		return () => clearInterval(again);
	});
	const allGaps = $derived(data.weeks.flatMap((w) => w.slots));
	const queue = $derived(
		adminQueue(
			queueInputFrom(data, {
				enquiries: enquiries.length,
				day: fmtDay,
				sync: live?.status === 'offline' ? 'offline' : check === 'unchecked' ? 'ok' : check
			})
		)
	);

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

<AdminHeader title="{hello}, {data.rota}">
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
		class="s-12"
		items={queue}
		weeks={data.weeks}
		canEdit={data.canEdit}
		inTurn={data.inTurn}
		{now}
	/>
	<SystemsStrip
		class="s-12"
		{lamps}
		coverTour="admin-next-up"
		confirmTour="who-confirmed"
		details={data.confirmCard.date ? { confirm: whoConfirmed } : {}}
	/>
	<div class="s-12 today-cols" class:solo={!hasMain}>
		{#if hasMain}
			<div class="stack">
				{#if data.swaps.length}
					<SwapCard swaps={data.swaps} canApprove={data.canEdit} />
				{/if}

				{#if hasDetail}
					<Card
						tour="cover-gaps"
						sem="cover"
						title="Cover and gaps"
						titleId="cover"
						figure={attention ? `${attention} to look at` : undefined}
						figureTone="warn"
						pad="flush"
					>
						<ul class="ui-list" aria-labelledby="cover">
							{#each cants as p (p.person + p.slot)}
								<ListRow
									sem="need-cant"
									title="{p.person} can't make it"
									meta="{SLOT_INFO[p.slot].job}, {serviceWords(SLOT_INFO[p.slot].service)}, {fmtDay(
										data.confirmCard.date ?? ''
									)}"
								>
									{#snippet trailing()}
										<Button
											size="sm"
											variant="secondary"
											href="/admin/schedule#week-{data.confirmCard.date}"
										>
											Find cover
										</Button>
									{/snippet}
								</ListRow>
							{/each}
							{#each data.offers as o (o.id)}
								<OfferRow
									offer={o}
									day={fmtDay(o.date)}
									ago={fmtAgo(o.createdAt, now)}
									canEdit={data.canEdit}
								/>
							{/each}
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
										{#each w.slots as s (`${s.id}:${s.slot}`)}
											<GapAsk {s} canEdit={data.canEdit} inTurn={data.inTurn} {now} lead={false} />
										{/each}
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
							{#each enquiries as e (e.id)}
								<ListRow
									sem="need-enquiries"
									title="{e.name} asked to try a Sunday"
									meta="{e.job}. {e.contact}{e.when ? `. ${fmtAgo(e.when, now)}` : ''}"
								>
									{#snippet status()}
										{#if e.emailed === 'sent'}
											<Badge tone="ok" dot>Coordinators emailed</Badge>
										{:else if e.emailed === 'failed'}
											<Badge tone="warn" dot>Email not sent</Badge>
										{/if}
									{/snippet}
									{#snippet trailing()}
										<form
											method="POST"
											action="?/enquiryDone"
											use:busyEnhance={{
												toast: true,
												success: `${e.name} moved to Contacted on the Enquiries board.`,
												optimistic: () => answer(e.id)
											}}
										>
											<input type="hidden" name="id" value={e.id} />
											<Button type="submit" size="sm" variant="secondary">
												Answered<span class="visually-hidden">, {e.name}</span>
											</Button>
										</form>
									{/snippet}
								</ListRow>
							{/each}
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

<style>
	/* The fold's bar already says it on a phone. */
	@media (max-width: 899px) {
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
		padding: var(--s-2) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.att {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	/* Phones: the heading already names the day, so the date tile goes. */
	.att > .adm-date {
		display: none;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.att h3 {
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
