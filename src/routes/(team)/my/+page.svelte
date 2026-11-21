<script lang="ts">
	// My Sundays (canvas artboard "My Sundays"): get ready for the next one, its details,
	// then everything coming up. The one animation moment is the progress bar filling.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { PROBLEM_FORM_URL, dateTile, jobWords, longDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.sundays);
	const next = $derived(s.next);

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

	onMount(() => {
		const h = new Date().getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
	});
	$effect(() => {
		calDone = next ? readCal(next.id) : false;
	});

	function timeLine(j: SundayCard['jobs'][number]) {
		if (!j.time) return 'See the note above';
		return `${withAmPm(j.time)}${j.arrive ? `, arrive ${j.arrive}` : ''}`;
	}

	const steps = $derived.by(() => {
		if (!next) return [];
		const r = s.ready;
		const total = r?.checklistSteps ?? 0;
		const ticked = r?.checklistDone ?? 0;
		const roles = [...new Set(next.jobs.map((j) => j.role))].join(' and ');
		return [
			{ title: "You're on the rota", sub: jobWords(next.jobs), done: true },
			{
				title: 'Know your time',
				sub: next.jobs
					.map((j) =>
						`${j.service} ${j.time ?? ''}${j.arrive ? `, arrive ${j.arrive}` : ''}`.trim()
					)
					.join('; '),
				done: true
			},
			{ title: 'Add it to your calendar', sub: 'So your phone reminds you', done: calDone },
			{
				title: 'Look over your checklist',
				sub: total ? `${ticked} of ${total} steps for ${roles}` : `No checklist for ${roles} yet`,
				done: total > 0 && ticked >= total
			}
		];
	});
	const count = $derived(steps.filter((x) => x.done).length);
	const nextStep = $derived(steps.find((x) => !x.done));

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
		if (c.special && c.note) return `${dateTile(c.date).weekday}, ${c.note}`;
		const j = c.jobs[0];
		if (j) return `${j.service}${j.time ? `, ${withAmPm(j.time)}` : ''}`;
		if (c.away) return "You told us you're away";
		if (c.standby) return 'Ready to step in if someone is ill';
		return 'Alongside the team';
	}
</script>

<svelte:head><title>My Sundays · Crestview Media Team</title></svelte:head>

<section class="t-band">
	<div class="t-band-in">
		<h1>{hello}, {data.rota}</h1>
		{#if next && nextStep}
			<p>
				Next step
				<a
					href={nextStep.title.startsWith('Look')
						? `/my/checklist?id=${encodeURIComponent(next.id)}`
						: '#ready-h'}
				>
					{nextStep.title} ›
				</a>
			</p>
		{:else if next}
			<p>You're ready for {longDate(next.date)}.</p>
		{:else}
			<p>Your Sundays, your checklist and swaps, all in one place.</p>
		{/if}
	</div>
</section>

<div class="page-wrap">
	<div class="t-grid my-grid">
		<div class="t-col">
			{#if next}
				<section class="t-card" aria-labelledby="ready-h">
					<div class="ready-top">
						<div class="ready-row">
							<h2 id="ready-h">Get ready for Sunday</h2>
							<span class="t-quiet strong">{count} of {steps.length} done</span>
						</div>
						<div
							class="bar"
							role="progressbar"
							aria-label="Ready for Sunday"
							aria-valuemin="0"
							aria-valuemax={steps.length}
							aria-valuenow={count}
						>
							<div class="fill" style="transform: scaleX({count / steps.length})"></div>
						</div>
					</div>
					<ol class="t-list">
						{#each steps as step, i (step.title)}
							<li>
								{#if step.done}
									<span class="num done" aria-hidden="true">
										<svg
											width="20"
											height="20"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2.6"
											stroke-linecap="round"
											stroke-linejoin="round"
										>
											<path d="M6.5 12.5l3.5 3.5L17.5 8.5" />
										</svg>
									</span>
								{:else}
									<span class="num" aria-hidden="true">{i + 1}</span>
								{/if}
								<span class="t-grow">
									<span class="t-title" class:soft={step.done}>{step.title}</span>
									<span class="t-quiet">{step.sub}</span>
									<span class="visually-hidden">{step.done ? 'Done' : 'To do'}</span>
								</span>
								{#if i === 2 && !step.done}
									<a
										class="tap btn-small"
										href="/my/calendar.ics?id={encodeURIComponent(next.id)}"
										download
										onclick={markCal}
									>
										Add
									</a>
								{:else if i === 3}
									<a
										class="tap btn-small sec"
										href="/my/checklist?id={encodeURIComponent(next.id)}"
									>
										Open
									</a>
								{:else}
									<span class="t-quiet" aria-hidden="true">Done</span>
								{/if}
							</li>
						{/each}
					</ol>
				</section>

				<section class="t-card" aria-labelledby="next-h">
					<div class="t-head">
						<h2 id="next-h">Your next Sunday</h2>
						<span class="t-pill">{next.when}</span>
					</div>
					<div class="t-body">
						<div>
							<p class="t-big">{longDate(next.date)}</p>
							{#if next.note}<p class="t-sub">{next.note}</p>{/if}
						</div>
						{#each next.jobs as j (j.slot)}
							<dl class="t-rows">
								<div>
									<dt>Service</dt>
									<dd>{j.service}</dd>
								</div>
								<div>
									<dt>Time</dt>
									<dd>{timeLine(j)}</dd>
								</div>
								<div>
									<dt>Where</dt>
									<dd>{j.room}</dd>
								</div>
								<div>
									<dt>Your job</dt>
									<dd><span class="chip tone-{j.tone}">{j.role}</span></dd>
								</div>
							</dl>
						{/each}
						{#if next.learning}
							<p class="t-quiet">Someone is learning alongside you this week.</p>
						{/if}
						<a
							class="tap btn-sec"
							href="/my/cant-make-it?id={encodeURIComponent(next.id)}"
							onclick={(e) => open(next, e)}
						>
							I can't make it
						</a>
					</div>
				</section>
			{:else}
				<section class="t-card" aria-labelledby="none-h">
					<div class="t-head"><h2 id="none-h">Your next Sunday</h2></div>
					<p class="t-empty">
						You're not on a job in the coming weeks. When the coordinators put you on the rota, it
						shows here straight away.
					</p>
				</section>
			{/if}
		</div>

		<div class="t-col">
			<section class="t-card" aria-labelledby="dates-h">
				<div class="t-head">
					<h2 id="dates-h">Coming up</h2>
					<a href="/my/details#away" class="head-link">Away dates</a>
				</div>
				{#if s.upcoming.length}
					<ul class="t-list">
						{#each s.upcoming as c (c.id)}
							{@const t = dateTile(c.date)}
							<li>
								<span
									class="tile tone-{c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')}"
									aria-hidden="true"
								>
									<span class="tile-m">{t.month}</span><span class="tile-d">{t.day}</span>
								</span>
								<span class="t-grow">
									<span class="visually-hidden">{longDate(c.date)}:</span>
									<span class="t-title">{rowTitle(c)}</span>
									<span class="t-quiet">{rowSub(c)}</span>
								</span>
								{#if c.jobs.length && !c.away}
									<a
										class="tap btn-small sec"
										href="/my/cant-make-it?id={encodeURIComponent(c.id)}"
										onclick={(e) => open(c, e)}
										aria-label="I can't make it on {longDate(c.date)}"
									>
										Can't go
									</a>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="t-empty">Nothing else on the rota for you yet.</p>
				{/if}
			</section>

			<section class="t-card" aria-labelledby="help-h">
				<div class="t-head"><h2 id="help-h">Need something?</h2></div>
				<div class="help">
					<a class="tap help-link" href={PROBLEM_FORM_URL} target="_blank" rel="noopener">
						Report a problem from Sunday<Icon name="chevron" size={20} />
					</a>
					<a class="tap help-link" href="/my/details#away">
						Tell us days you'll be away<Icon name="chevron" size={20} />
					</a>
					{#if data.role !== 'volunteer'}
						<a class="tap help-link" href="/admin">
							Open the coordinator area<Icon name="chevron" size={20} />
						</a>
					{/if}
					<p class="t-quiet ask">Questions? Ask {s.coordinators || 'the coordinators'}.</p>
				</div>
			</section>
		</div>
	</div>
</div>

<CantMakeItSheet bind:card={sheetFor} coordinators={s.coordinators} />

<style>
	.ready-top {
		padding: 18px 18px 4px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.ready-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.ready-row h2 {
		font-size: 19px;
		font-weight: 700;
	}
	.strong {
		font-weight: 600;
		white-space: nowrap;
	}
	.bar {
		height: 8px;
		border-radius: 999px;
		background: var(--sf2);
		overflow: hidden;
	}
	.fill {
		height: 8px;
		border-radius: 999px;
		background: var(--acc);
		transform-origin: left;
		animation: fill 1100ms var(--ease-out) 150ms both;
		transition: transform 700ms var(--ease-out);
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
	.num {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: 999px;
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--ink3);
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 16px;
		font-weight: 700;
	}
	.num.done {
		box-shadow: none;
		background: var(--okbg);
		color: var(--ok);
	}
	.soft {
		color: var(--ink2);
	}
	.head-link {
		font-size: 16px;
		font-weight: 600;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
	.help {
		padding: 0 18px;
		display: flex;
		flex-direction: column;
	}
	.help-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 56px;
		padding: 8px 0;
		border-bottom: 1px solid var(--ln);
		font-size: 18px;
		font-weight: 500;
		color: var(--ink);
		text-decoration: none;
	}
	.help-link :global(svg) {
		color: var(--ink3);
		flex-shrink: 0;
	}
	.ask {
		padding: 14px 0 16px;
		line-height: 1.45;
	}
	/* 1024 to 1439px: the 3:2 grid left "Coming up" too narrow, so every "Can't go" button
	   dropped under its text. Equal columns keep date, text and button on one line. */
	@media (min-width: 1024px) and (max-width: 1439px) {
		.my-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.my-grid .t-grow {
			min-width: 7rem;
		}
	}
</style>
