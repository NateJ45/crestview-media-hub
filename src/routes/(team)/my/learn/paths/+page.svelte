<script lang="ts">
	// My jobs (docs/ACADEMY-PLAN.md phase 4, DESIGN.md "Job pages"): one job at a time, in four
	// sections: Path (the steps, the next one lifted; you tick guides and videos, Sunday steps
	// are signed off), Practice (the job's trainer, drills and courses), Guides (the job's guide
	// section) and If something goes wrong (its cards, opening on the one help page). From 720px
	// all four stack; on a phone section chips (?view=) show one at a time. Under 720px the job
	// picker is one button that opens a sheet; under 1024px the docked ActionBar carries the next
	// step (the floating pill from 1024px).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { BlockBody } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import NextStepFab from '#lib/components/training/NextStepFab.svelte';
	import { haptic, rise } from '#lib/motion.js';
	import { tick, untrack } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import {
		ActionBar,
		Badge,
		Button,
		Card,
		ListRow,
		PageAside,
		Tabs,
		WhoCan
	} from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import { guideJobs } from '#lib/academy-library.js';
	import TellUs from './TellUs.svelte';
	import TrainerPathLead from '#lib/components/trainers/TrainerPathLead.svelte';
	import { mayOpenTrainers, trainerForJob } from '#lib/trainers.js';
	import { pathNeeds, stepsLeftWords } from '#lib/page-aside.js';
	import { can } from '#lib/capabilities.js';
	import { jobRecord } from '#lib/catalog.js';
	import { leadNames, mayDo } from '#lib/who-can.js';
	import { drillHref, drillsForPath } from '#lib/practice/drills.js';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import PathPicker from '#lib/components/academy/PathPicker.svelte';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import {
		STEP_INFO,
		leaderNextNote,
		leaderWords,
		pathProgress,
		stepDoor,
		type PathStep,
		type StepDoor
	} from '#lib/training-paths.js';
	import { longDate } from '#lib/team.js';
	import { plural } from '#lib/format.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import PhoneToolbar from '#lib/components/ui/PhoneToolbar.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Right on the server too: filled in later, the page drew the first job's path and then swapped it.
	let job = $state(untrack(() => data.job));
	// A link to another job (Start here, a search) is followed while the page is open. Only the address
	// moves it: a tick loads the page's data again and must leave the picked job alone.
	const named = $derived(page.url.searchParams.get('job') ?? '');
	let last = untrack(() => named);
	$effect.pre(() => {
		if (named === last) return;
		last = named;
		if (data.paths.some((p) => p.job === named)) job = named;
	});
	// A tick shows at once (DESIGN.md "Saves that show at once"): the step's mark, the count and
	// the next step move before the hub answers, and go back with an error toast if it refuses.
	const ticks = new Overlay<boolean>();
	const path = $derived.by(() => {
		const p = data.paths.find((x) => x.job === job) ?? data.paths[0];
		if (!p || !p.steps.some((s) => ticks.has(`${p.job}|${s.id}`))) return p;
		const steps = p.steps.map((s) => {
			const k = `${p.job}|${s.id}`;
			if (!ticks.has(k)) return s;
			if (!ticks.shown(k, !!s.mark)) return { ...s, mark: null };
			// A stand-in mark until the reloaded data brings the stored one.
			const at = new Date().toISOString();
			const mark = s.mark ?? {
				id: `pending-${s.id}`,
				person: '',
				job: p.job,
				kind: s.kind,
				note: '',
				sheet: null,
				stepId: s.id,
				sunday: null,
				doneAt: at,
				doneBy: ''
			};
			return { ...s, mark };
		});
		const prog = pathProgress(
			steps,
			steps.filter((s) => s.mark).map((s) => ({ stepId: s.id }))
		);
		return { ...p, steps, done: prog.done, nextId: prog.next?.id ?? null };
	});
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';
	let ticking = false;
	// The first names of the job's own team's leaders, for every "a leader signs this off" sentence.
	const team = $derived(jobRecord(path.job)?.team ?? 'av');
	const leaders = $derived(leaderWords(leadNames(team, 'signOff', page.data.whoLeads)));
	const needs = $derived(pathNeeds(path.steps, leaders));
	// The job's trainer, for the "start here" block (DESIGN.md "Trainers").
	const trainer = $derived(mayOpenTrainers(page.data.myRoles) ? trainerForJob(path.job) : null);
	// A step the track opened (or the reader folded); the next step starts open.
	let opened = $state<Record<string, boolean>>({});
	$effect(() => {
		void job;
		opened = {};
	});
	async function pick(id: string) {
		opened[id] = true;
		await tick();
		const el = document.getElementById(`step-${id}`);
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		el?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
		el?.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
	}
	// The docked bar (under 1024px): the next step, shown only while its row is off screen. The
	// tick stays inside the row. A Sunday step has no link, so its button shows the step.
	let away = $state(false);
	$effect(() => {
		const id = path.nextId;
		void view;
		away = false;
		const el = id ? document.getElementById(`step-${id}`) : null;
		if (!el) return;
		const io = new IntersectionObserver(([e]) => (away = !e.isIntersecting), { threshold: 0.1 });
		io.observe(el);
		return () => io.disconnect();
	});
	const bar = $derived.by((): { primary: Action; note: string } | null => {
		const s = path.steps.find((x) => x.id === path.nextId);
		if (!s) return null;
		const show: Action = { label: 'Show the step', onclick: () => pick(s.id) };
		if (STEP_INFO[s.kind].who === 'coordinator') {
			return { primary: show, note: leaderNextNote(s.title, leaders) };
		}
		const to = stepDoor(s) ?? door(s);
		return {
			primary: to ? { label: to.out ? 'Watch the video' : to.label, href: to.href } : show,
			note: `Next: ${s.title}`
		};
	});
	// A step with nothing linked still opens something: a guide step the job's guides, a Sunday
	// step the next day they are on this job.
	const day = $derived(data.ahead.find((a) => a.job === path.job)?.date ?? '');
	function door(s: PathStep): StepDoor | null {
		if (s.kind === 'guide' && jobGuides.length)
			return {
				href: `/my/learn/library?kind=guide&job=${path.job}`,
				label: `See the ${path.label} guides`
			};
		if (STEP_INFO[s.kind].who === 'coordinator' && day)
			return {
				href: `/my/schedule/${day}`,
				label: `Open ${longDate(day)}`,
				note: `You are down for ${path.label} that day.`
			};
		return null;
	}
	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	// The four sections; a phone shows the one in the address (?view=), Path by default.
	const VIEWS = [
		{ id: 'path', label: 'Path', sem: 'paths' },
		{ id: 'practise', label: 'Practice', sem: 'practice' },
		{ id: 'guides', label: 'Guides', sem: 'guides' },
		{ id: 'wrong', label: 'If it goes wrong', sem: 'act-report' }
	] as const;
	const view = $derived(
		VIEWS.find((v) => v.id === page.url.searchParams.get('view'))?.id ?? 'path'
	);
	const viewHref = (v: string) => `/my/learn/paths?job=${job}&view=${v}`;
	const drills = $derived(can(page.data.myRoles, 'practice.play') ? drillsForPath(path.job) : []);
	const jobGuides = $derived(
		data.guides.filter((g) => guideJobs(g).includes(path.job as never)).slice(0, 8)
	);
	const cards = $derived(data.panic.filter((c) => c.job === path.tone));
	// Somebody else's job, and nobody has put them on it: who can, and a note that asks.
	const notMine = $derived(
		!path.done && !/^Train/.test(path.level) && !day && !mayDo(page.data.myRoles, 'tryJob', team)
	);
	// The step that is next is a leader's, and nobody has told them: who signs it, and a note that asks.
	const told = $derived(data.told.includes(path.job));
	const asksSignOff = $derived(
		!notMine && !told && needs.next !== null && STEP_INFO[needs.next.kind].who === 'coordinator'
	);
	// "Already know this job? Tell us": opens straight away from an old /my/training link.
	// svelte-ignore state_referenced_locally
	let telling = $state(!!data.tell && page.url.searchParams.get('tell') === '1');
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
</script>

<Seo title="My jobs" noindex />

<div class="page-wrap page-col">
	<AcademyHeader current="/my/learn/paths">
		{#snippet actions()}
			{#if data.tell}
				<span class="from-1024">
					<Button variant="secondary" onclick={() => (telling = true)}>
						Already know a job? Tell us
					</Button>
				</span>
			{/if}
		{/snippet}
	</AcademyHeader>
	{#if data.tell}<TellUs bind:open={telling} tell={data.tell} form={form as never} />{/if}

	<div class="jobs" data-tour="path-jobs">
		<div class="phone-hide"><PathPicker paths={data.paths} bind:value={job} /></div>
		<div class="below-720"><PathPicker compact paths={data.paths} bind:value={job} /></div>
	</div>

	<PageAside first label="This path at a glance">
		{#if form?.message}
			<p class={form.ok ? 'note-good' : 'note-bad'} role="status" in:rise={{ duration: 160, y: 4 }}>
				{form.message}
			</p>
		{/if}

		<!-- The Academy tabs are a phone's one row of chips: the path's sections sit behind "Filter". -->
		<div class="job-tabs" data-tour="job-sections">
			<PhoneToolbar
				label="{path.label} sections"
				sheetTitle="Sections"
				active={view === 'path' ? 0 : 1}
			>
				{#snippet controls()}
					<Tabs
						stay
						phone="chips"
						label="{path.label} sections"
						items={VIEWS.map((v) => ({ href: viewHref(v.id), label: v.label, sem: v.sem }))}
						current={viewHref(view)}
					/>
				{/snippet}
			</PhoneToolbar>
		</div>

		<section class="job-sec stack" class:on={view === 'path'} aria-label="Path">
			{#if data.intros[path.job]?.blocks?.length}
				<Card tour="path-about" title="About this path" job={path.tone as Tone}>
					<BlockBody doc={data.intros[path.job]} pageKey={`path-${path.job}`} />
				</Card>
			{/if}

			{#if notMine}
				<Card label="Try {path.label}">
					<div class="stack">
						<p class="pa-text">
							<strong>{path.label} is not one of your jobs yet.</strong> These steps are how people learn
							it. Look through them, and ask when you would like to try.
						</p>
						<WhoCan can="tryJob" {team} about="Trying {path.label}" />
					</div>
				</Card>
			{/if}

			<p class="pa-text mastery">
				{#if path.level === 'Trained'}
					You're Trained on this job. The steps are here if you want a refresher.
				{:else if needs.done}
					<strong>{needs.done} of {needs.total}</strong> steps done
				{:else}
					<strong>{plural(needs.total, 'step')}</strong> to learn this job
				{/if}
			</p>

			<PathSteps
				xp
				interactive
				key
				{leaders}
				{told}
				asks={asksSignOff}
				bind:opened
				steps={path.steps}
				nextId={path.nextId}
				tone={path.tone}
				{door}
				{guideTitle}
				courseTitle={(slug) => data.courses.find((c) => c.slug === slug)?.title ?? 'the course'}
			>
				{#snippet action(s)}
					{#if STEP_INFO[s.kind].who === 'self'}
						<form
							method="POST"
							action="?/tick"
							use:busyEnhance={ticks.enhance(`${path.job}|${s.id}`, !s.mark, {
								reset: false,
								offline: true,
								before: () => {
									ticking = !s.mark;
								},
								optimistic: () => {
									// Only a tick counts as earned, not taking one off.
									if (ticking) haptic('tap');
								}
							})}
						>
							<input type="hidden" name="job" value={path.job} />
							<input type="hidden" name="step" value={s.id} />
							<input type="hidden" name="done" value={s.mark ? '0' : '1'} />
							{#if s.mark}
								<Button type="submit" variant="quiet">Take the tick off</Button>
							{:else}
								<Button type="submit" variant="secondary" icon="check">I've done this</Button>
							{/if}
						</form>
					{:else if asksSignOff && s.id === path.nextId}
						<WhoCan can="signOff" {team} about="{s.title}, on my {path.label} path" />
					{/if}
				{/snippet}
			</PathSteps>

			{#if data.tell}
				<ul class="ui-list below-1024">
					<ListRow
						title="Already know this job? Tell us"
						size="dense"
						onclick={() => (telling = true)}
					/>
				</ul>
			{/if}

			<NextStepFab stepId={path.level === 'Trained' ? null : path.nextId} onjump={pick} />
			{#if bar && path.level !== 'Trained'}
				<ActionBar
					desktop="hide"
					label="Your next step"
					primary={bar.primary}
					note={bar.note}
					hidden={view !== 'path' || !away}
				/>
			{/if}
		</section>

		<!-- Practice: the job's trainer (behind its own capability), drills and courses. Photo and
		     Video have no trainer, so their courses lead here. -->
		<section class="job-sec stack" class:on={view === 'practise'} aria-labelledby="sec-practise">
			<h2 id="sec-practise" class="group-band">Practice</h2>
			{#if trainer}
				{#key path.job}<TrainerPathLead {trainer} job={path.job} />{/key}
			{/if}
			{#if drills.length || needs.courses.length}
				<Card pad="flush" label="Drills and courses for {path.label}">
					<ul class="ui-list two-up" data-vt-cards>
						{#each needs.courses as c (c)}
							<ListRow
								title={data.courses.find((x) => x.slug === c)?.title ?? 'The course'}
								meta="Course"
								href="/my/learn/c/{c}"
								sem="courses"
							/>
						{/each}
						{#each drills as d (d.id)}
							<ListRow
								title={d.title}
								meta="Practice drill · {d.skill}"
								href={drillHref(d)}
								sem="practice"
							/>
						{/each}
					</ul>
				</Card>
			{:else if !trainer}
				<p class="more-link">
					Nothing to practise for this job yet. The guides below are the place to start.
				</p>
			{/if}
		</section>

		<!-- From 1280px the two short lists sit side by side; on a phone each is its own view. -->
		<div class="dash">
			<section class="job-sec stack s-6" class:on={view === 'guides'} aria-labelledby="sec-guides">
				<h2 id="sec-guides" class="group-band">Guides</h2>
				{#if jobGuides.length}
					<Card
						pad="flush"
						label="{path.label} guides"
						link={{ href: `/my/learn/library?kind=guide&job=${path.job}`, label: 'All of them' }}
					>
						<ul class="ui-list" data-vt-cards>
							{#each jobGuides as g (g.slug)}
								<ListRow title={g.title} href="/wiki/{g.slug}" sem="guides" />
							{/each}
						</ul>
					</Card>
				{:else}
					<p class="more-link">
						No guides for this job yet. <a href="/wiki">Browse every guide</a>.
					</p>
				{/if}
			</section>

			<section class="job-sec stack s-6" class:on={view === 'wrong'} aria-labelledby="sec-wrong">
				<h2 id="sec-wrong" class="group-band">If something goes wrong</h2>
				<Card pad="flush" label="{path.label}: if something goes wrong">
					<ul class="ui-list" data-vt-cards>
						{#each cards as c (c.slug)}
							<ListRow
								title={c.title}
								href="/my/help?card={encodeURIComponent(c.slug)}"
								sem="act-report"
							/>
						{/each}
						<ListRow
							title="Get help now"
							meta="Every quick card, the guides and the problem form"
							href="/my/help"
							sem="act-report"
						/>
					</ul>
				</Card>
			</section>
		</div>

		{#snippet aside()}
			<Card title={path.level === 'Trained' ? path.label : path.title} job={path.tone as Tone}>
				{#snippet action()}
					{#if can(page.data.myRoles, 'training.edit')}
						<EditThis href="/admin/paths/{path.job}" />
					{/if}
				{/snippet}
				<div class="pa-words">
					<strong>{path.level === 'Trained' ? 'Trained' : stepsLeftWords(needs.left)}</strong>
					<span class="pa-flex">
						Your level on the rota:
						<Badge tone={levelTone(path.level)}>{path.level || 'Not filled in yet'}</Badge>
					</span>
				</div>
				{#if needs.next && path.level !== 'Trained'}
					<p class="pa-text"><span>Next:</span> {needs.next.title}</p>
				{/if}
				{#if needs.signOff && path.level !== 'Trained'}<p class="pa-text">{needs.signOff}</p>{/if}
			</Card>
		{/snippet}
	</PageAside>
</div>
