<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// My Sundays (Dashboard template): greeting, then a 12-column grid: the next Sunday
	// (countdown, jobs) beside getting ready (a ring and the steps), your next Sundays beside
	// the team for this Sunday, and help in one slim row.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		Meter,
		PageHeader,
		StatusLamp,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { inWords, serviceStatus } from '#lib/service-status.js';
	import { vtName } from '#lib/motion.js';
	import { PROBLEM_FORM_URL, longDate, shortDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import CoverAsks from './CoverAsks.svelte';
	import DateTile from './DateTile.svelte';
	import NewsCard from './NewsCard.svelte';
	import StepMark from './StepMark.svelte';
	import SundayMorning from './SundayMorning.svelte';
	import { servingToday } from '#lib/team-morning.js';
	import { readySteps } from '#lib/team-ready.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.sundays);
	const next = $derived(s.next);
	const t = $derived(data.team);
	const teamGroups = $derived(t.rows.flatMap((r) => r.groups));
	// On a day you serve, the page leads with the Sunday-morning layout (booth piece D).
	const morning = $derived(servingToday(next, data.today));
	const myGroups = $derived(
		next && t.date === next.date ? teamGroups.filter((g) => g.members.some((m) => m.you)) : []
	);
	const daysTo = $derived(
		next
			? Math.round(
					(Date.parse(`${next.date}T12:00:00Z`) - Date.parse(`${data.today}T12:00:00Z`)) / 864e5
				)
			: null
	);

	let hello = $state('Hello');
	let calDone = $state(false);
	let sheetFor = $state<SundayCard | null>(null);

	const calKey = (id: string) => `cv-cal-${id}`;
	function readCal(id: string) {
		try {
			return localStorage.getItem(calKey(id)) === '1';
		} catch {
			return false;
		}
	}
	function markCal() {
		calDone = true;
		try {
			if (next) localStorage.setItem(calKey(next.id), '1');
		} catch {
			/* private mode: the tick just won't be remembered */
		}
	}

	let now = $state(new Date());
	onMount(() => {
		now = new Date();
		const h = now.getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});
	// Your services on the day, for the live/next lamp beside the countdown.
	const onDay = $derived.by(() => {
		const services = next
			? [...new Map(next.jobs.filter((j) => j.time).map((j) => [j.service, j.time!])).entries()]
			: [];
		return serviceStatus(now, {
			isoDate: next?.date.slice(0, 10) ?? '',
			services: services.map(([name, time]) => ({ name, time }))
		});
	});
	$effect(() => {
		calDone = next ? readCal(next.id) : false;
	});

	const steps = $derived(next ? readySteps(next, s.ready, calDone, next.confirmed) : []);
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
	const count = $derived(steps.filter((x) => x.done).length);
	const nextStep = $derived(steps.find((x) => !x.done));
	const checklistHref = $derived(next ? `/my/checklist?id=${encodeURIComponent(next.id)}` : '');

	const lede = $derived(
		morning && next
			? `Today you're on ${[...new Set(next.jobs.map((j) => j.role))].join(' and ')}. Everything for the booth is here.`
			: !next
				? 'Your Sundays, your checklist and swaps, all in one place.'
				: nextStep
					? `${count} of ${steps.length} things done for your next Sunday. Next: ${nextStep.title.toLowerCase()}.`
					: `You're ready for your next Sunday. Thank you.`
	);

	function open(card: SundayCard, e: MouseEvent) {
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		e.preventDefault();
		sheetFor = card;
	}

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
		// The date tile beside it is decorative, so the short date stays in the words.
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

<div class="page-wrap">
	<!-- The date is said once, in the card below: no date chips up here. -->
	<PageHeader title="{hello}, {data.rota}" {lede} />

	<div class="dash">
		<CoverAsks
			requests={data.requests}
			result={form && 'request' in form
				? (form as { request?: string; filled?: boolean; message?: string })
				: null}
		/>
		{#if next && morning}
			<SundayMorning
				{next}
				ready={s.ready}
				status={onDay}
				groups={myGroups}
				problem={confirmProblem}
				oncant={(e: MouseEvent) => open(next, e)}
			/>
		{:else if next}
			<!-- The next Sunday: countdown, your jobs, the two things you might do. -->
			<Card
				class="s-8 m-12"
				tone="sky"
				title="Your next Sunday"
				figure={longDate(next.date)}
				figureTone="sky"
			>
				<div class="hero" style:view-transition-name={vtName('sunday', next.date)}>
					<div class="count">
						<DateTile date={next.date} size="lg" />
						<p class="count-text">
							{#if daysTo !== null && daysTo > 1}
								<strong>{daysTo}</strong><span>days to go</span>
							{:else}
								<strong class="word">{daysTo === 0 ? 'Today' : 'Tomorrow'}</strong>
							{/if}
						</p>
						{#if daysTo === 0 && onDay.service}
							<!-- On the day: the booth's tally language, from the clock only. -->
							<p class="lamp-line" role="status">
								<StatusLamp state={onDay.state} />
								<span>
									{onDay.state === 'live'
										? `${onDay.service.name} should be on air now`
										: `${onDay.service.name} in ${inWords(onDay.minutes)}`}
								</span>
							</p>
						{/if}
					</div>

					<div class="next-actions">
						<!-- Both states take the same row height, so nothing moves when it flips. -->
						<div class="say">
							{#if next.confirmed}
								<div class="said">
									<StatusMark>You've said you'll be there</StatusMark>
									<form method="POST" action="?/unconfirm" use:enhance={sayIt}>
										<input type="hidden" name="id" value={next.id} />
										<Button variant="quiet" type="submit" disabled={saying}>Change my mind</Button>
									</form>
								</div>
							{:else}
								<form class="say-form" method="POST" action="?/confirm" use:enhance={sayIt}>
									<input type="hidden" name="id" value={next.id} />
									<Button type="submit" icon="check" disabled={saying}>I'll be there</Button>
								</form>
							{/if}
						</div>
						<Button variant="secondary" href="/my/this-sunday" iconEnd="arrow-right">
							Who's on with me
						</Button>
						<Button
							variant="quiet"
							href="/my/cant-make-it?id={encodeURIComponent(next.id)}"
							onclick={(e: MouseEvent) => open(next, e)}
						>
							I can't make it
						</Button>
						{#if confirmProblem}
							<p class="problem" role="alert">{confirmProblem}</p>
						{/if}
					</div>

					<ul class="jobs">
						{#each next.jobs as j (j.slot)}
							<li class="job">
								<div class="job-head">
									<Badge tone={j.tone}>{j.role}</Badge>
									<Badge tone={j.service === 'Contemporary' ? 'svcC' : 'svcT'}>{j.service}</Badge>
								</div>
								<dl class="facts">
									<div>
										<dt><Icon name="clock" size={20} /> Arrive</dt>
										<dd>{j.arrive ?? (j.time ? withAmPm(j.time) : 'See the note')}</dd>
									</div>
									<div>
										<dt><Icon name="play" size={20} /> Service</dt>
										<dd>{j.time ? withAmPm(j.time) : 'See the note'}</dd>
									</div>
									<div>
										<dt><Icon name="route" size={20} /> Where</dt>
										<dd>{j.room}</dd>
									</div>
								</dl>
							</li>
						{/each}
					</ul>
				</div>
				{#if next.note}<p class="quiet">{next.note}</p>{/if}
				{#if next.learning}
					<p class="quiet">Someone is learning alongside you this week.</p>
				{/if}
			</Card>

			<!-- Getting ready at a glance: the ring and the one thing to do next. -->
			<Card
				class="s-4 m-12"
				title="Get ready for Sunday"
				figure="{count} of {steps.length}"
				figureTone={count === steps.length ? 'ok' : 'default'}
			>
				<div class="ring">
					<Meter
						value={count}
						max={steps.length}
						label="Steps done for Sunday"
						unit="ready"
						size={124}
					/>
					<p class="ring-text">
						{#if nextStep}
							<span class="quiet">Next</span>
							<strong>{nextStep.title}</strong>
							<span class="quiet">{nextStep.sub}</span>
						{:else}
							<strong>All set. Thank you.</strong>
						{/if}
					</p>
				</div>
				<div class="ring-act">
					{#if nextStep?.key === 'confirm'}
						<form method="POST" action="?/confirm" use:enhance={sayIt}>
							<input type="hidden" name="id" value={next.id} />
							<Button variant="secondary" type="submit" icon="check" full disabled={saying}>
								I'll be there
							</Button>
						</form>
					{:else if nextStep?.key === 'calendar'}
						<Button
							href="/my/calendar.ics?id={encodeURIComponent(next.id)}"
							download
							icon="calendar"
							onclick={markCal}
							full
						>
							Add to my calendar
						</Button>
					{:else if nextStep?.key === 'checklist' || (s.ready && s.ready.checklistSteps > 0)}
						<Button
							variant={nextStep?.key === 'checklist' ? 'primary' : 'secondary'}
							href={checklistHref}
							iconEnd="arrow-right"
							full
						>
							Open my checklist
						</Button>
					{/if}
				</div>
			</Card>

			<!-- Each step, with its action -->
			<Card class="s-5 m-12" title="Step by step" pad="flush">
				<ul class="ui-list">
					{#each steps as step, i (step.key)}
						<ListRow
							title={step.title}
							meta={step.key === nextStep?.key ? `Up next. ${step.sub}` : step.sub}
							current={step.key === nextStep?.key}
						>
							{#snippet leading()}<StepMark done={step.done} n={i + 1} />{/snippet}
							{#snippet trailing()}
								<span class="visually-hidden">{step.done ? 'Done' : 'To do'}</span>
								{#if step.key === 'confirm' && !step.done}
									<form method="POST" action="?/confirm" use:enhance={sayIt}>
										<input type="hidden" name="id" value={next.id} />
										<Button variant="secondary" type="submit" icon="check" disabled={saying}>
											Yes
										</Button>
									</form>
								{:else if step.key === 'calendar' && !step.done}
									<Button
										variant="secondary"
										href="/my/calendar.ics?id={encodeURIComponent(next.id)}"
										download
										icon="calendar"
										onclick={markCal}
									>
										Add
									</Button>
								{:else if step.key === 'checklist'}
									<Button variant="secondary" href={checklistHref}>Open</Button>
								{:else}
									<span class="done-word" aria-hidden="true">Done</span>
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			</Card>
		{:else}
			<Card class="s-12" title="Your next Sunday">
				<EmptyState title="No Sundays for you just yet" icon="calendar">
					When the coordinators put you on the rota, it shows here straight away.
					{#snippet action()}
						<Button variant="secondary" href="/my/this-sunday">See who's on this Sunday</Button>
					{/snippet}
				</EmptyState>
			</Card>
		{/if}

		{#if data.news.items.length}
			<NewsCard {...data.news} />
		{/if}

		<!-- Everything coming up for you -->
		<Card
			class={morning ? 's-12' : next ? 's-7 m-12' : 's-6 m-12'}
			title="Your next Sundays"
			figure={s.upcoming.length ? `${s.upcoming.length} more` : undefined}
			link={{ href: '/my/details#away', label: 'Away dates' }}
			pad="flush"
		>
			{#if s.upcoming.length}
				<ul class="ui-list">
					{#each s.upcoming as c (c.id)}
						<ListRow title={rowTitle(c)} meta={rowSub(c)} current={c.id === next?.id}>
							{#snippet leading()}
								<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
							{/snippet}
							{#snippet trailing()}
								{#if c.confirmed}<Badge tone="ok">Confirmed</Badge>{/if}
								{#if c.jobs.length && !c.away}
									<Button
										variant="quiet"
										href="/my/cant-make-it?id={encodeURIComponent(c.id)}"
										onclick={(e: MouseEvent) => open(c, e)}
										aria-label="I can't make it on {longDate(c.date)}"
									>
										I can't make it
									</Button>
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			{:else}
				<p class="side-empty">Nothing else on the rota for you yet.</p>
			{/if}
		</Card>

		{#if !morning}
			<!-- The team for the next service day -->
			<Card
				class={next ? 's-12' : 's-6 m-12'}
				title={t.date && next && t.date === next.date
					? 'Your team this Sunday'
					: 'The team this Sunday'}
				figure={t.date ? shortDate(t.date) : undefined}
				link={{ href: '/my/this-sunday', label: 'See it all' }}
				pad="flush"
			>
				{#if teamGroups.length === 0}
					<p class="side-empty">The rota for this Sunday isn't out yet.</p>
				{:else}
					<div class="team">
						{#each teamGroups as g, gi (gi)}
							<div class="tg">
								<p class="tg-head">
									<Badge tone={g.kind}>{g.title}</Badge>
									{#if g.time}<span class="quiet">{withAmPm(g.time)}, {g.room}</span>{/if}
								</p>
								<ul class="tm">
									{#each g.members as m (m.role)}
										<li class:you={m.you} class:needed={m.needed}>
											<span class="av tone-{m.needed ? 'none' : m.tone}" aria-hidden="true">
												{m.needed ? '?' : m.name.slice(0, 1)}
											</span>
											<span class="tm-name">
												{m.needed ? 'Someone needed' : m.you ? `${m.name} (you)` : m.name}
											</span>
											{#if m.confirmed}<StatusMark>Confirmed</StatusMark>{/if}
											<Badge tone={m.needed ? 'warn' : m.tone}>{m.role}</Badge>
										</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
				{/if}
			</Card>

			<!-- Something not working: straight into the guides -->
			<Card class="s-12" title="Something not working?" pad="md">
				<p class="guides-line">
					No sound, no picture, a slide that will not move? The guides have the fix, step by step.
				</p>
				<div class="guides-acts">
					<Button icon="search" onclick={() => openSearch()}>Search the guides</Button>
					<Button variant="secondary" href="/wiki">Browse the guides</Button>
				</div>
			</Card>
		{/if}

		<!-- Help, in one slim row -->
		<Card class="s-12" title="Need something?" pad="flush">
			<ul class="ui-list help">
				<ListRow
					title="Report a problem from Sunday"
					meta={data.formsInApp ? 'A short form' : 'A short form, opens in a new tab'}
					href={data.formsInApp ? '/my/problem' : PROBLEM_FORM_URL}
				/>
				{#if data.formsInApp}
					<ListRow title="Check in" meta="Your service, how often, days away" href="/my/check-in" />
					<ListRow title="My training" meta="Which jobs you can do" href="/my/training" />
				{/if}
				<ListRow
					title="Tell us days you'll be away"
					meta="So nobody puts you on"
					href="/my/details#away"
				/>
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
			<p class="ask">Questions? Ask {s.coordinators || 'the coordinators'}.</p>
		</Card>
	</div>
</div>

<CantMakeItSheet bind:card={sheetFor} coordinators={s.coordinators} cover={data.cover} />

<style>
	.guides-line {
		color: var(--ink2);
		max-width: 62ch;
	}
	.guides-acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.quiet {
		color: var(--ink2);
	}

	/* Next Sunday hero */
	.hero {
		display: grid;
		gap: var(--s-5);
		align-items: start;
	}
	/* Phones: the date, then the two actions, then the detail, so "I can't make it" is on
	   the first screen. Wider: the countdown on the left, jobs and actions on the right. */
	@media (min-width: 640px) {
		.hero {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.count {
			grid-row: 1 / span 2;
		}
		.jobs {
			grid-column: 2;
			grid-row: 1;
		}
		.next-actions {
			grid-column: 2;
			grid-row: 2;
		}
	}
	.count {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-4);
	}
	.count-text {
		display: flex;
		flex-direction: column;
		line-height: 1.05;
	}
	.count-text strong {
		font-family: var(--serif);
		font-size: clamp(44px, 4vw, 64px);
		font-weight: 600;
		letter-spacing: -0.02em;
		color: var(--acc);
		font-variant-numeric: tabular-nums;
	}
	.count-text strong.word {
		font-size: var(--t-2xl);
	}
	.lamp-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		font-weight: 600;
		color: var(--ink2);
	}
	.count-text span {
		font-size: var(--t-base);
		font-weight: 600;
		color: var(--ink2);
	}
	@media (min-width: 640px) {
		.count {
			flex-direction: column;
			align-items: flex-start;
			padding-right: var(--s-5);
			border-right: 1px solid color-mix(in srgb, var(--sky) 25%, transparent);
			min-height: 100%;
		}
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 900px) {
		.jobs:has(> li + li) {
			grid-template-columns: 1fr 1fr;
		}
	}
	.job {
		background: var(--sf);
		border-radius: var(--r-md);
		padding: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.job-head {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	/* Three big facts: when to arrive, when it starts, where. */
	/* The job box decides: one column when tiny, arrive and service side by side with
	   where under them on phones, all three in a row when there is room. */
	.job {
		container-type: inline-size;
	}
	.facts {
		margin: 0;
		display: grid;
		gap: var(--s-3) var(--s-5);
		grid-template-columns: minmax(0, 1fr);
	}
	@container (min-width: 15rem) {
		.facts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.facts > div:last-child {
			grid-column: 1 / -1;
		}
	}
	@container (min-width: 30rem) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.facts > div:last-child {
			grid-column: auto;
		}
	}
	.facts > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.facts dt {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.facts dd {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: 700;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	.next-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	/* "I'll be there" and its confirmed state share one box, so the row never changes height.
	   The state fades in; reduced motion gets no movement at all. */
	.say {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
	}
	.say-form,
	.said {
		animation: said-in var(--dur-2) var(--ease-out) both;
	}
	.said {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--btn-h);
		padding-left: var(--s-4);
		border-radius: var(--r-pill);
		background: var(--okbg);
	}
	.said :global(.mark) {
		font-size: var(--t-base);
	}
	.problem {
		flex-basis: 100%;
		color: var(--badink);
		font-weight: 600;
	}
	@keyframes said-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.say-form,
		.said {
			animation-name: said-fade;
		}
		@keyframes said-fade {
			from {
				opacity: 0;
			}
		}
	}

	/* Getting ready */
	.ring {
		display: flex;
		align-items: center;
		gap: var(--s-5);
	}
	.ring-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.ring-text strong {
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.ring-act {
		margin-top: auto;
	}
	.done-word {
		color: var(--ok);
		font-weight: 600;
	}
	@media (max-width: 479px) {
		/* On narrow phones the green tick says it; the hidden "Done" still reads aloud. */
		.done-word {
			display: none;
		}
	}
	@media (max-width: 359px) {
		/* The ring sits beside its words (Monarch's getting-started card) until 360px. */
		.ring {
			flex-direction: column;
			align-items: flex-start;
		}
	}

	/* The team this Sunday */
	.team {
		display: grid;
		gap: 0;
	}
	.tg {
		padding: var(--s-4) var(--s-5);
	}
	.tg + .tg {
		border-top: 1px solid var(--ln);
	}
	.tg-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-bottom: var(--s-3);
	}
	.tm {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2) var(--s-4);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
	}
	.tm li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		min-width: 0;
	}
	.tm-name {
		flex: 0 1 auto;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.tm li.you .tm-name {
		color: var(--acc);
	}
	.tm li.needed .tm-name {
		color: var(--warn);
	}
	.av {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: 50%;
		font-weight: 700;
		background: var(--sf2);
		color: var(--ink);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.av.tone-sound {
		background: var(--soundbg);
		color: var(--sound);
	}
	.av.tone-pp {
		background: var(--ppbg);
		color: var(--pp);
	}
	.av.tone-stream {
		background: var(--streambg);
		color: var(--stream);
	}
	.av.tone-cam {
		background: var(--cambg);
		color: var(--cam);
	}

	/* Help row */
	@media (min-width: 1024px) {
		.help {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.ui-list.help > :global(li + li) {
			border-top: 0;
			border-left: 1px solid var(--ln);
		}
	}
	.side-empty,
	.ask {
		padding: var(--s-4) var(--s-5) var(--s-5);
		color: var(--ink2);
	}
	.ask {
		border-top: 1px solid var(--ln);
	}
</style>
