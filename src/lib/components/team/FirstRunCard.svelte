<script lang="ts">
	// "Get set up" on My Sundays: a slim checklist (the Monarch getting-started card, DESIGN.md
	// "References"). The header says "2 of 6" over a thin meter. Two groups: "Start here", then
	// "Make it yours", which stays folded until the first group is done ("Show" opens it anyway).
	// Each step is one whole-row button with a status mark (an empty ring to do, a ticked circle
	// when done), a small grey time and a chevron. A done step is greyed with a tick and no
	// controls. Pressing a to-do row opens ONLY that row's own control under it, one at a time,
	// nothing open at first, with a quiet "Skip" that ticks the step the same way doing it does.
	// Remembered in D1 per person (first_run), never on the device. "Not now" puts the card away;
	// it also goes once every step is done or skipped. The inline variant (inside the Welcome
	// card) keeps its own numbered tiles.
	import { onMount, untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import ThemeChoice from '../ThemeChoice.svelte';
	import TextSizeChoice from '../TextSizeChoice.svelte';
	import { Button, Card, SegMeter } from '../ui/index.js';
	import CalendarSubscribe from './CalendarSubscribe.svelte';
	import InstallSteps from '../pwa/InstallSteps.svelte';
	import { postAction } from '#lib/forms/enhance.js';
	import { appear } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import { shortDate } from '#lib/team.js';
	import {
		FIRST_RUN_GROUPS,
		firstRunSteps,
		type FirstRunGroup,
		minutesWord,
		type FirstRunState,
		type FirstRunStep
	} from '#lib/first-run.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { FeedLinks } from '#lib/server/calendar-feed.js';

	let {
		state: initial,
		calendar,
		inline = false,
		newcomer = null
	}: {
		state: FirstRunState;
		calendar: FeedLinks | null;
		/** Inside the Welcome card: the steps are tiles of its grid, with no card or ring of their own. */
		inline?: boolean;
		/**
		 * Someone new (newcomer.ts): the same one list, fitted to them (flow audit package 6). The
		 * First Sunday pack joins "Start here" and the path names their job; "Not now" also hides
		 * the welcome. There is no second card called "Getting started" any more.
		 */
		newcomer?: {
			plan: { date: string; buddy: string } | null;
			job: { job: string; label: string; done: number; total: number } | null;
		} | null;
	} = $props();

	type Step = { id: FirstRunStep; title: string; group: FirstRunGroup; minutes: number };
	// Inside the welcome panel the tour is its own first tile, so it is not listed twice.
	const steps = $derived.by<Step[]>(() => {
		const base: Step[] = firstRunSteps(!!calendar)
			.filter((s) => !inline || s.id !== 'tour')
			.map((s) => ({ ...s }));
		if (!newcomer) return base;
		const out: Step[] = [];
		for (const s of base) {
			if (s.id === 'learn')
				out.push({
					...s,
					title: newcomer.job ? `Open the ${newcomer.job.label} path` : 'Pick a job path'
				});
			else out.push(s);
			if (s.id === 'profile')
				out.push({ id: 'pack', title: 'Read the First Sunday pack', group: 'start', minutes: 3 });
		}
		return out;
	});
	const pathHref = $derived(
		newcomer?.job ? `/my/learn/paths?job=${newcomer.job.job}` : '/my/learn'
	);
	// svelte-ignore state_referenced_locally
	let done = $state<FirstRunStep[]>([...initial.done]);
	// What the server ticks while the page is open (finishing the welcome tour).
	$effect(() => {
		const fresh = initial.done.filter((s) => !untrack(() => done).includes(s));
		if (fresh.length) done = [...untrack(() => done), ...fresh];
	});
	let away = $state(false);
	const count = $derived(steps.filter((s) => done.includes(s.id)).length);
	// One row open at a time (accordion); nothing is open at first.
	const uid = $props.id();
	let openId = $state<FirstRunStep | null>(null);
	const all = $derived(count === steps.length);
	// The two groups; the second waits, folded, until the first is done or "Show" is pressed.
	const groups = $derived(
		FIRST_RUN_GROUPS.map((g) => ({ ...g, steps: steps.filter((s) => s.group === g.key) })).filter(
			(g) => g.steps.length
		)
	);
	const startDone = $derived(
		steps.filter((s) => s.group === 'start').every((s) => done.includes(s.id))
	);
	let showYours = $state(false);

	async function mark(step: FirstRunStep) {
		if (done.includes(step)) return;
		done = [...done, step];
		if (openId === step) openId = null;
		try {
			await postAction('/my/get-set-up?/step', { step });
		} catch (e) {
			done = done.filter((d) => d !== step);
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}

	async function notNow() {
		away = true;
		try {
			await postAction('/my/get-set-up?/dismiss', {});
			// Someone new: the welcome goes too, as its old "Hide" did.
			if (newcomer) await postAction('/my/first-sunday?/hide', {});
			toast.show({ message: 'Put away. Your calendar and settings are in More.', tone: 'ok' });
		} catch (e) {
			away = false;
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}

	// Opened from the home screen already: that step is done.
	onMount(() => {
		if (matchMedia('(display-mode: standalone)').matches) void mark('home-screen');
	});
</script>

{#snippet controls(id: FirstRunStep)}
	{#if id === 'tour'}
		<p class="how">Thirty seconds: where everything is.</p>
		<p>
			<Button
				size="sm"
				variant="secondary"
				icon="play"
				onclick={() => tourStore.start('welcome-team')}
			>
				Start the tour
			</Button>
		</p>
	{:else if id === 'profile'}
		<p class="how">A picture and a line about you, so new people know who is who.</p>
		<p>
			<Button size="sm" variant="secondary" icon="user" href="/my/details#profile">
				Set up my profile
			</Button>
		</p>
	{:else if id === 'calendar' && calendar}
		<CalendarSubscribe links={calendar} onused={() => mark('calendar')} />
	{:else if id === 'appearance'}
		<div class="choices">
			<ThemeChoice compact />
			<TextSizeChoice compact />
		</div>
		<p>
			<Button size="sm" variant="secondary" onclick={() => mark('appearance')}>
				That suits me
			</Button>
		</p>
	{:else if id === 'pack'}
		<p class="how">
			{newcomer?.plan
				? `What your first morning is like. Your day is ${shortDate(newcomer.plan.date)}${newcomer.plan.buddy ? ` with ${newcomer.plan.buddy}` : ''}.`
				: 'What the morning is like, and who to ask.'}
		</p>
		<form method="POST" action="/my/get-set-up?/step">
			<input type="hidden" name="step" value="pack" />
			<input type="hidden" name="next" value="/my/first-sunday" />
			<Button type="submit" size="sm" variant="secondary" icon="route">Read the pack</Button>
		</form>
	{:else if id === 'learn'}
		{#if newcomer?.job}
			<p class="how">{newcomer.job.done} of {newcomer.job.total} steps done.</p>
		{/if}
		<form method="POST" action="/my/get-set-up?/step">
			<input type="hidden" name="step" value="learn" />
			<input type="hidden" name="next" value={pathHref} />
			<Button type="submit" size="sm" variant="secondary" icon="route">
				Open my learning path
			</Button>
		</form>
	{:else if id === 'home-screen'}
		<InstallSteps compact oninstalled={() => mark('home-screen')} />
		<p>
			<Button size="sm" variant="secondary" onclick={() => mark('home-screen')}>
				I've added it
			</Button>
		</p>
	{/if}
{/snippet}

{#snippet list()}
	<ol class="steps inline">
		{#each steps as s, i (s.id)}
			{@const ok = done.includes(s.id)}
			<li class:ok>
				<span class="mark" aria-hidden="true">
					{#if ok}<Icon name="check" size={16} stroke={3} />{:else}{i + 1}{/if}
				</span>
				<div class="body">
					<p class="t">
						{s.title}{#if ok}<span class="visually-hidden">, done</span>{/if}
					</p>
					{#if !ok}{@render controls(s.id)}{/if}
				</div>
			</li>
		{/each}
	</ol>
{/snippet}

{#if !away && !all}
	{#if inline}
		{@render list()}
	{:else}
		<Card
			sem="get-set-up"
			title="Get set up"
			figure={count === 0 ? `${steps.length} steps` : `${count} of ${steps.length}`}
			pad="flush"
		>
			{#snippet action()}
				<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
			{/snippet}
			{#if count > 0}
				<div class="meter">
					<SegMeter value={count} max={steps.length} label="Steps done" unit="done" thin />
				</div>
			{/if}
			{#each groups as g (g.key)}
				{@const folded = g.key === 'yours' && !startDone && !showYours}
				<section class="grp" aria-labelledby="fr-{uid}-g-{g.key}">
					<div class="gh">
						<h3 id="fr-{uid}-g-{g.key}">{g.title}</h3>
						{#if g.key === 'yours' && !startDone}
							<Button
								size="sm"
								variant="quiet"
								aria-expanded={showYours}
								aria-controls="fr-{uid}-l-{g.key}"
								onclick={() => (showYours = !showYours)}
							>
								{showYours ? 'Hide' : 'Show'}
							</Button>
						{/if}
					</div>
					<ul class="rows" id="fr-{uid}-l-{g.key}" hidden={folded}>
						{#each folded ? [] : g.steps as s (s.id)}
							{@const ok = done.includes(s.id)}
							{@const isOpen = openId === s.id}
							<li class="row" class:ok in:appear>
								{#if ok}
									<div class="head">
										<span class="mk on" aria-hidden="true">
											<Icon name="check" size={16} stroke={3} />
										</span>
										<span class="rt">{s.title}<span class="visually-hidden">, done</span></span>
									</div>
								{:else}
									<button
										type="button"
										class="head"
										aria-expanded={isOpen}
										aria-controls="fr-{uid}-{s.id}"
										onclick={() => (openId = isOpen ? null : s.id)}
									>
										<span class="mk" aria-hidden="true"></span>
										<span class="rt">{s.title}</span>
										<span class="tm">{minutesWord(s.minutes)}</span>
										<span class="cv" class:open={isOpen} aria-hidden="true">
											<Icon name="chevron" size={20} />
										</span>
									</button>
									<div class="panel" id="fr-{uid}-{s.id}" hidden={!isOpen}>
										{#if isOpen}
											<div class="inner" in:appear>
												{@render controls(s.id)}
												<p class="skip">
													<Button size="sm" variant="quiet" onclick={() => mark(s.id)}>
														Skip<span class="visually-hidden">: {s.title}</span>
													</Button>
												</p>
											</div>
										{/if}
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</Card>
	{/if}
{/if}

<style>
	.meter {
		padding: var(--s-3) var(--card-pad) var(--s-2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows[hidden] {
		display: none;
	}
	.grp + .grp {
		border-top: 1px solid var(--ln);
	}
	/* A group's name, with "Show" at the end of the folded one. */
	.gh {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: 0 var(--card-pad);
	}
	.gh h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	/* The small time a step takes, grey, before the chevron. */
	.tm {
		flex: none;
		color: var(--ink3);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.row + .row {
		border-top: 1px solid var(--ln);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-2) var(--card-pad);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
	}
	button.head {
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	button.head:hover {
		background: var(--sf2);
	}
	button.head:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.mk {
		flex: none;
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		box-shadow: var(--ring-2);
	}
	.mk.on {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.rt {
		flex: 1;
		min-width: 0;
		font-weight: var(--w-semi);
	}
	.row.ok .rt {
		color: var(--ink3);
		font-weight: var(--w-medium);
	}
	.cv {
		flex: none;
		display: grid;
		color: var(--ink3);
	}
	.cv :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	.cv.open :global(svg) {
		transform: rotate(90deg);
	}
	.panel[hidden] {
		display: none;
	}
	.inner {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-1) var(--card-pad) var(--s-4) calc(var(--card-pad) + var(--s-6) + var(--s-3));
	}
	.inner :global(p) {
		margin: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.cv :global(svg) {
			transition: none;
		}
	}
	/* Inline: each step is a tile of the Welcome card's grid (the list itself steps aside). */
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.steps.inline {
		display: contents;
	}
	.steps.inline li {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		box-shadow: var(--ring-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.ok .mark {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.body p {
		margin: 0;
	}
	.t {
		font-weight: var(--w-semi);
		line-height: 28px; /* raw-ok: one line centred beside the 28px mark */
	}
	.ok .t {
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	.choices {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.how {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
