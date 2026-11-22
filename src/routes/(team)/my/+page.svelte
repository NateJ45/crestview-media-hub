<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// My Sundays: one lead, the next Sunday as a ticket (when, arrive by, job, where, who is
	// beside you, one answer). Under it, in lower weight: the checklist as one row, the Sundays
	// after it as a short list, and one "Need something?" list.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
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
	import { inWords, serviceStatus } from '#lib/service-status.js';
	import { rise, vtName } from '#lib/motion.js';
	import { TROUBLESHOOTING_HREF, arriveBy, fixesFor, servingToday } from '#lib/team-morning.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { PROBLEM_FORM_URL, longDate, shortDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import CoverAsks from './CoverAsks.svelte';
	import DateTile from './DateTile.svelte';
	import NewsCard from './NewsCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.sundays);
	const next = $derived(s.next);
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
	let now = $state(new Date());
	onMount(() => {
		now = new Date();
		const h = now.getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const tick = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(tick);
	});
	// Your services on the day, for the live/next lamp.
	const onDay = $derived.by(() => {
		const services = next
			? [...new Map(next.jobs.filter((j) => j.time).map((j) => [j.service, j.time!])).entries()]
			: [];
		return serviceStatus(now, {
			isoDate: next?.date.slice(0, 10) ?? '',
			services: services.map(([name, time]) => ({ name, time }))
		});
	});

	// A refused confirm (the row changed under them) says why, under the button.
	const confirmProblem = $derived(
		form && !('request' in form) && !form.confirmed && form.message ? form.message : ''
	);
	let saying = $state(false);
	function sayIt() {
		saying = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			saying = false;
		};
	}

	const ready = $derived(s.ready);
	const checklistHref = $derived(next ? `/my/checklist?id=${encodeURIComponent(next.id)}` : '');
	const arrive = $derived(next ? arriveBy(next.jobs) : null);
	const status = $derived(
		morning && next
			? `Today you're on ${[...new Set(next.jobs.map((j) => j.role))].join(' and ')}.`
			: !next
				? 'Your Sundays, your checklist and swaps, all in one place.'
				: next.confirmed
					? "You've said you'll be there. Thank you."
					: 'Let us know if you can make your next Sunday.'
	);

	function rowTitle(c: SundayCard) {
		if (c.away) return 'Away';
		if (c.jobs.length) {
			const roles = c.jobs.map((j) => j.role).join(' and ');
			return c.learning ? `${roles}, learning too` : roles;
		}
		if (c.learning) return 'Learning';
		if (c.standby) return 'On standby';
		return 'On the rota';
	}
	function rowSub(c: SundayCard) {
		const day = shortDate(c.date);
		if (c.special && c.note) return `${day}, ${c.note}`;
		const j = c.jobs[0];
		if (j) return `${day}, ${j.service}${j.time ? ` ${withAmPm(j.time)}` : ''}`;
		if (c.away) return `${day}, you told us`;
		if (c.standby) return `${day}, ready to step in`;
		return `${day}, alongside the team`;
	}
</script>

<svelte:head><title>My Sundays · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="{hello}, {data.rota}" {status} />

	<div class="stack lead">
		<CoverAsks
			requests={data.requests}
			result={form && 'request' in form
				? (form as { request?: string; filled?: boolean; message?: string })
				: null}
		/>

		<div class="col-rail">
			<div class="stack">
				{#if next}
					<Card tone="sky" pad="lg" label="Your next Sunday">
						<div class="ticket" style:view-transition-name={vtName('sunday', next.date)}>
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

							<dl class="facts">
								<div class="fact">
									<dt>Arrive by</dt>
									<dd class="big">{arrive ?? 'See the note'}</dd>
								</div>
								<div class="fact">
									<dt>Your job</dt>
									<dd>
										<ul class="jobs">
											{#each next.jobs as j (j.slot)}
												<li class="jobblock" style:background={`var(--${j.tone}bg)`}>
													<JobCell job={j.tone} name={j.role} />
													<span class="sub">
														{j.service}{j.time ? ` ${withAmPm(j.time)}` : ''}, {j.room}
													</span>
												</li>
											{/each}
										</ul>
									</dd>
								</div>
								{#if beside.length}
									<div class="fact">
										<dt>Beside you</dt>
										<dd>
											<ul class="jobs">
												{#each beside as m (m.role)}
													<li>
														<Avatar name={m.name} size={40} />
														<span>{m.name}</span>
														<span class="sub">{m.role}</span>
													</li>
												{/each}
											</ul>
										</dd>
									</div>
								{/if}
							</dl>
							{#if next.note}<p class="sub">{next.note}</p>{/if}
							{#if next.learning}
								<p class="sub">Someone is learning alongside you this week.</p>
							{/if}

							<!-- Both states take the same row height, so nothing moves when it flips. -->
							<div class="say">
								{#if next.confirmed}
									<div class="said" in:rise={{ duration: 140 }}>
										<StatusMark>You've said you'll be there</StatusMark>
										<form method="POST" action="?/unconfirm" use:enhance={sayIt}>
											<input type="hidden" name="id" value={next.id} />
											<Button variant="secondary" type="submit" disabled={saying}>
												Change my mind
											</Button>
										</form>
									</div>
								{:else}
									<form method="POST" action="?/confirm" use:enhance={sayIt}>
										<input type="hidden" name="id" value={next.id} />
										<Button type="submit" icon="check" disabled={saying}>I'll be there</Button>
									</form>
								{/if}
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
							</div>
							{#if confirmProblem}<p class="problem" role="alert">{confirmProblem}</p>{/if}
						</div>
					</Card>
				{:else}
					<Card label="Your next Sunday">
						<EmptyState title="No Sundays for you just yet" icon="calendar">
							When the coordinators put you on the rota, it shows here straight away.
							{#snippet action()}
								<Button variant="secondary" href="/my/this-sunday">See who's on this Sunday</Button>
							{/snippet}
						</EmptyState>
					</Card>
				{/if}

				<Card
					title="Your next Sundays"
					figure={s.upcoming.length ? `${s.upcoming.length} more` : undefined}
					pad="flush"
				>
					{#if s.upcoming.length}
						<p class="hint">Open a Sunday if you can't make it.</p>
						<ul class="ui-list">
							{#each s.upcoming as c (c.id)}
								<ListRow
									title={rowTitle(c)}
									meta={rowSub(c)}
									href={c.jobs.length && !c.away
										? `/my/cant-make-it?id=${encodeURIComponent(c.id)}`
										: undefined}
								>
									{#snippet leading()}
										<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
									{/snippet}
									{#snippet status()}
										{#if c.confirmed}<Badge tone="ok">Confirmed</Badge>{/if}
									{/snippet}
								</ListRow>
							{/each}
						</ul>
					{:else}
						<p class="hint">Nothing else on the rota for you yet.</p>
					{/if}
				</Card>
			</div>
			<div class="rail">
				{#if next}
					<Card pad="flush" label="For this Sunday">
						<ul class="ui-list">
							{#if ready && ready.checklistSteps > 0}
								<ListRow
									title="Your checklist for Sunday"
									meta={ready.checklistDone === ready.checklistSteps
										? 'Every step ticked. Thank you.'
										: `${ready.checklistDone} of ${ready.checklistSteps} steps ticked`}
									href={checklistHref}
								/>
							{/if}
							<ListRow
								title="Who's on with me"
								meta="The whole team for this Sunday"
								href="/my/this-sunday"
							/>
							<ListRow
								title="The order of the service"
								meta="What your job does at each point"
								href="/my/this-sunday/order"
							/>
						</ul>
					</Card>
				{/if}
				{#if morning && next}
					<!-- Service day: the fastest way to a fix for your jobs, quiet and under the ticket. -->
					<Card title="Something's wrong?" pad="flush">
						<ul class="ui-list">
							{#each fixesFor([...new Set(next.jobs.map((j) => j.tone))]) as f (f.href)}
								<ListRow title={f.title} href={f.href} />
							{/each}
							<ListRow
								title="Every troubleshooting guide"
								meta="Sound, slides, stream, cameras"
								href={TROUBLESHOOTING_HREF}
							/>
						</ul>
						<p class="hint">
							<Button variant="quiet" icon="search" onclick={() => openSearch()}>
								Search the guides
							</Button>
						</p>
					</Card>
				{/if}

				<Card title="Need something?" pad="flush">
					<ul class="ui-list">
						{#if !morning}
							<ListRow
								title="Something not working?"
								meta="Browse the guides, or press Ctrl K to search"
								href="/wiki"
							/>
						{/if}
						<ListRow
							title="Report a problem from Sunday"
							meta={data.formsInApp ? 'A short form' : 'A short form, opens in a new tab'}
							href={data.formsInApp ? '/my/problem' : PROBLEM_FORM_URL}
						/>
						{#if data.formsInApp}
							<ListRow
								title="Check in"
								meta="Your service, how often, days away"
								href="/my/check-in"
							/>
							<ListRow title="My training" meta="Which jobs you can do" href="/my/training" />
						{/if}
						<ListRow
							title="Tell us days you'll be away"
							meta="So nobody puts you on"
							href="/my/details#away"
						/>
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
						{:else}
							<ListRow title="Learn the jobs" meta="Free videos to watch at home" href="/learn" />
						{/if}
					</ul>
					<p class="hint">Questions? Ask {s.coordinators || 'the coordinators'}.</p>
				</Card>
				{#if data.news.items.length}
					<NewsCard {...data.news} />
				{/if}
			</div>
		</div>
	</div>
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
	.tk-date {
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
	.big {
		font-size: var(--t-2xl);
		font-weight: 700;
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
	.problem {
		margin: 0;
		color: var(--bad);
		font-weight: 600;
	}
	@media (min-width: 720px) {
		.facts {
			grid-template-columns: auto 1fr 1fr;
		}
	}
</style>
