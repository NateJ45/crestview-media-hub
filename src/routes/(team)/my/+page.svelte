<script lang="ts">
	// My Sundays (Dashboard template): greeting, then the next Sunday and getting ready for
	// it in the main column, and everything coming up plus help at the side.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		PageHeader,
		ProgressBar
	} from '#lib/components/ui/index.js';
	import { vtName } from '#lib/motion.js';
	import { PROBLEM_FORM_URL, longDate, shortDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import DateTile from './DateTile.svelte';
	import StepMark from './StepMark.svelte';
	import { readySteps } from '#lib/team-ready.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.sundays);
	const next = $derived(s.next);

	let hello = $state('Hello');
	let today = $state('');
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

	onMount(() => {
		const now = new Date();
		const h = now.getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		today = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
	});
	$effect(() => {
		calDone = next ? readCal(next.id) : false;
	});

	const steps = $derived(next ? readySteps(next, s.ready, calDone) : []);
	const count = $derived(steps.filter((x) => x.done).length);
	const nextStep = $derived(steps.find((x) => !x.done));
	const checklistHref = $derived(next ? `/my/checklist?id=${encodeURIComponent(next.id)}` : '');

	const lede = $derived(
		!next
			? 'Your Sundays, your checklist and swaps, all in one place.'
			: nextStep
				? `${count} of ${steps.length} things done for ${longDate(next.date)}. Next: ${nextStep.title.toLowerCase()}.`
				: `You're ready for ${longDate(next.date)}. Thank you.`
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
	<PageHeader title="{hello}, {data.rota}" {lede}>
		{#snippet meta()}
			{#if today}<Badge>{today}</Badge>{/if}
			{#if next}<Badge tone="info" dot>Next Sunday {next.when.toLowerCase()}</Badge>{/if}
		{/snippet}
	</PageHeader>

	<div class="grid-main">
		<div class="stack">
			{#if next}
				<Card tone="sky" pad="lg" label="Your next Sunday">
					<div class="next">
						<div class="next-top" style:view-transition-name={vtName('sunday', next.date)}>
							<DateTile date={next.date} size="lg" />
							<div class="next-when">
								<h2 class="next-h">Your next Sunday</h2>
								<p class="next-date">{longDate(next.date)}</p>
								{#if next.note}<p class="quiet">{next.note}</p>{/if}
							</div>
						</div>

						<ul class="jobs">
							{#each next.jobs as j (j.slot)}
								<li class="job tone-{j.tone}">
									<div class="job-head">
										<Badge tone={j.tone}>{j.role}</Badge>
										<Badge tone={j.service === 'Contemporary' ? 'svcC' : 'svcT'}>{j.service}</Badge>
									</div>
									<dl class="facts">
										<div>
											<dt><Icon name="clock" size={20} /> Time</dt>
											<dd>
												{#if j.time}
													{withAmPm(j.time)}{#if j.arrive}<span class="quiet">
															, arrive {j.arrive}
														</span>{/if}
												{:else}
													See the note above
												{/if}
											</dd>
										</div>
										<div>
											<dt><Icon name="route" size={20} /> Where</dt>
											<dd>{j.room}</dd>
										</div>
									</dl>
								</li>
							{/each}
						</ul>
						{#if next.learning}
							<p class="quiet">Someone is learning alongside you this week.</p>
						{/if}

						<div class="next-actions">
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
						</div>
					</div>
				</Card>

				<Card pad="flush" label="Get ready for Sunday">
					<div class="ready-head">
						<h2 class="card-h">Get ready for Sunday</h2>
						<ProgressBar value={count} max={steps.length} label="Steps done" />
					</div>
					<ul class="ui-list">
						{#each steps as step, i (step.key)}
							<ListRow title={step.title} meta={step.sub}>
								{#snippet leading()}<StepMark done={step.done} n={i + 1} />{/snippet}
								{#snippet trailing()}
									<span class="visually-hidden">{step.done ? 'Done' : 'To do'}</span>
									{#if step.key === 'calendar' && !step.done}
										<Button
											variant={nextStep?.key === 'calendar' ? 'primary' : 'secondary'}
											href="/my/calendar.ics?id={encodeURIComponent(next.id)}"
											download
											icon="calendar"
											onclick={markCal}
										>
											Add
										</Button>
									{:else if step.key === 'checklist'}
										<Button
											variant={nextStep?.key === 'checklist' ? 'primary' : 'secondary'}
											href={checklistHref}
										>
											Open
										</Button>
									{:else}
										<span class="done-word" aria-hidden="true">Done</span>
									{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
			{:else}
				<Card pad="lg" label="Your next Sunday">
					<EmptyState title="No Sundays for you just yet" icon="calendar">
						When the coordinators put you on the rota, it shows here straight away.
						{#snippet action()}
							<Button variant="secondary" href="/my/this-sunday">See who's on this Sunday</Button>
						{/snippet}
					</EmptyState>
				</Card>
			{/if}
		</div>

		<div class="stack">
			<Card pad="flush" label="Coming up">
				<div class="side-head">
					<h2 class="card-h">Coming up</h2>
					<a href="/my/details#away" class="head-link">Away dates</a>
				</div>
				{#if s.upcoming.length}
					<ul class="ui-list">
						{#each s.upcoming as c (c.id)}
							<ListRow title={rowTitle(c)} meta={rowSub(c)} current={c.id === next?.id}>
								{#snippet leading()}
									<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
								{/snippet}
								{#snippet trailing()}
									{#if c.jobs.length && !c.away}
										<Button
											variant="quiet"
											href="/my/cant-make-it?id={encodeURIComponent(c.id)}"
											onclick={(e: MouseEvent) => open(c, e)}
											aria-label="I can't make it on {longDate(c.date)}"
										>
											Can't go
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

			<Card pad="flush" label="Need something?">
				<div class="side-head"><h2 class="card-h">Need something?</h2></div>
				<ul class="ui-list">
					<ListRow
						title="Report a problem from Sunday"
						meta="A short form, opens in a new tab"
						href={PROBLEM_FORM_URL}
					/>
					<ListRow
						title="Tell us days you'll be away"
						meta="So nobody puts you on"
						href="/my/details#away"
					/>
					{#if data.role !== 'volunteer'}
						<ListRow
							title="Open the coordinator area"
							meta="Schedule, roster and setup"
							href="/admin"
						/>
					{/if}
				</ul>
				<p class="ask">Questions? Ask {s.coordinators || 'the coordinators'}.</p>
			</Card>
		</div>
	</div>
</div>

<CantMakeItSheet bind:card={sheetFor} coordinators={s.coordinators} />

<style>
	.next {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.next-top {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.next-when {
		min-width: 0;
	}
	.next-h {
		font-size: var(--t-base);
		font-weight: 600;
		color: var(--ink2);
	}
	.next-date {
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: 600;
		line-height: 1.15;
		margin-top: 2px;
	}
	.quiet {
		color: var(--ink2);
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.jobs:has(> li + li) {
			grid-template-columns: 1fr 1fr;
		}
	}
	.job {
		background: var(--sf);
		border-radius: var(--r-md);
		box-shadow: inset 0 0 0 1px var(--ln);
		padding: var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		border-left: 5px solid var(--jc, var(--ln2));
	}
	.tone-sound {
		--jc: var(--soundsolid, var(--sound));
	}
	.tone-pp {
		--jc: var(--ppsolid, var(--pp));
	}
	.tone-stream {
		--jc: var(--streamsolid, var(--stream));
	}
	.tone-cam {
		--jc: var(--camsolid, var(--cam));
	}
	.job-head {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.facts {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.facts > div {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		align-items: baseline;
	}
	.facts dt {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 6.5rem;
		color: var(--ink2);
	}
	.facts dt :global(svg) {
		align-self: center;
	}
	.facts dd {
		margin: 0;
		font-weight: 600;
	}
	.next-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.ready-head {
		padding: var(--s-5) var(--s-5) var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.card-h {
		font-size: var(--t-md);
		font-weight: 700;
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
		.next-date {
			font-size: var(--t-lg);
		}
	}
	.side-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-5) var(--s-5) var(--s-2);
	}
	.head-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-weight: 600;
		color: var(--acc);
	}
	.side-empty,
	.ask {
		padding: var(--s-4) var(--s-5) var(--s-5);
		color: var(--ink2);
	}
</style>
