<script lang="ts">
	// My jobs (docs/ACADEMY-PLAN.md phase 4, DESIGN.md "Job pages"): one job at a time, in four
	// sections: Path (the steps, the next one lifted; you tick guides and videos, Sunday steps
	// are signed off), Practise (the job's trainer, drills and courses), Guides (the job's guide
	// section) and If something goes wrong (its cards, opening on the one help page). From 720px
	// all four stack; on a phone in-page Tabs (?view=) show one at a time.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { BlockBody } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import PathTrack from '#lib/components/training/PathTrack.svelte';
	import NextStepFab from '#lib/components/training/NextStepFab.svelte';
	import LevelChip from '#lib/components/game/LevelChip.svelte';
	import RankRail from '#lib/components/console/RankRail.svelte';
	import { haptic } from '#lib/motion.js';
	import { tick } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Badge, Button, Card, ListRow, PageAside, Ring, Tabs } from '#lib/components/ui/index.js';
	import { guideJobs } from '#lib/academy-library.js';
	import TellUs from './TellUs.svelte';
	import TrainerPathLead from '#lib/components/trainers/TrainerPathLead.svelte';
	import { mayOpenTrainers, trainerForJob } from '#lib/trainers.js';
	import { pathNeeds, stepsLeftWords } from '#lib/page-aside.js';
	import { can } from '#lib/capabilities.js';
	import { drillHref, drillsForPath } from '#lib/practice/drills.js';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import PathPicker from '#lib/components/academy/PathPicker.svelte';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import { STEP_INFO } from '#lib/training-paths.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let job = $state('');
	$effect.pre(() => {
		if (!job) job = data.job;
	});
	const path = $derived(data.paths.find((p) => p.job === job) ?? data.paths[0]);
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';
	let busy = $state<string | null>(null);
	// Goes up each time you tick a step here: the rank rail gives the earned moment.
	let bump = $state(0);
	let ticking = false;
	const needs = $derived(pathNeeds(path.steps));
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
	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	// The four sections; a phone shows the one in the address (?view=), Path by default.
	const VIEWS = [
		{ id: 'path', label: 'Path', sem: 'paths' },
		{ id: 'practise', label: 'Practise', sem: 'practice' },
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
	// "Already know this job? Tell us": opens straight away from an old /my/training link.
	// svelte-ignore state_referenced_locally
	let telling = $state(!!data.tell && page.url.searchParams.get('tell') === '1');
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
</script>

<Seo title="My jobs" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		lede="Each job's path, practice, guides and what to do when something goes wrong. Tick the guides and videos as you go; a coordinator signs off the Sundays."
	>
		{#snippet actions()}
			{#if data.tell}
				<Button variant="secondary" onclick={() => (telling = true)}>
					Already know a job? Tell us
				</Button>
			{/if}
		{/snippet}
	</AcademyHeader>
	{#if data.tell}<TellUs bind:open={telling} tell={data.tell} form={form as never} />{/if}

	<div class="jobs" data-tour="path-jobs">
		<PathPicker paths={data.paths} bind:value={job} />
	</div>

	<PageAside first label="This path at a glance">
		{#if form?.message}
			<p class={form.ok ? 'note-good' : 'note-bad'} role="status">{form.message}</p>
		{/if}

		<div class="job-tabs" data-tour="job-sections">
			<Tabs
				stay
				label="{path.label} sections"
				items={VIEWS.map((v) => ({ href: viewHref(v.id), label: v.label, sem: v.sem }))}
				current={viewHref(view)}
			/>
		</div>

		<section class="job-sec stack" class:on={view === 'path'} aria-label="Path">
			{#if data.intros[path.job]?.blocks?.length}
				<Card tour="path-about" title="About this path" job={path.tone as Tone}>
					<BlockBody doc={data.intros[path.job]} pageKey={`path-${path.job}`} />
				</Card>
			{/if}

			<!-- Phone: the level and the rank strip are on Progress and in the card (about 190px). -->
			{#if data.gameLevel}
				<div class="phone-hide">
					<LevelChip
						level={data.gameLevel.level}
						title={data.gameLevel.title}
						xp={data.gameLevel.xp}
					/>
				</div>
			{/if}
			<div class="phone-hide">
				<RankRail
					level={path.level}
					done={needs.done}
					total={needs.total}
					tone={path.tone as Tone}
					{bump}
				/>
			</div>
			<p class="pa-text mastery">
				<strong>{needs.done} of {needs.total}</strong> steps to sign-off
			</p>
			<PathTrack steps={path.steps} nextId={path.nextId} onpick={pick} />

			<PathSteps
				xp
				interactive
				bind:opened
				steps={path.steps}
				nextId={path.nextId}
				tone={path.tone}
				{guideTitle}
				courseTitle={(slug) => data.courses.find((c) => c.slug === slug)?.title ?? 'the course'}
			>
				{#snippet action(s)}
					{#if STEP_INFO[s.kind].who === 'self'}
						<form
							method="POST"
							action="?/tick"
							use:busyEnhance={{
								busy: (b) => (busy = b ? s.id : null),
								reset: false,
								before: () => {
									ticking = !s.mark;
								},
								after: (r) => {
									// Only a tick counts as earned, not taking one off.
									if (r.type === 'success' && ticking) {
										bump += 1;
										haptic('tap');
									}
								}
							}}
						>
							<input type="hidden" name="job" value={path.job} />
							<input type="hidden" name="step" value={s.id} />
							<input type="hidden" name="done" value={s.mark ? '0' : '1'} />
							{#if s.mark}
								<Button type="submit" variant="quiet" busy={busy === s.id}>
									Take the tick off
								</Button>
							{:else}
								<Button type="submit" variant="secondary" icon="check" busy={busy === s.id}>
									I've done this
								</Button>
							{/if}
						</form>
					{/if}
				{/snippet}
			</PathSteps>

			<NextStepFab stepId={path.nextId} onjump={pick} />
		</section>

		<!-- Practise: the job's trainer (behind its own capability), drills and courses. Photo and
		     Video have no trainer, so their courses lead here. -->
		<section class="job-sec stack" class:on={view === 'practise'} aria-labelledby="sec-practise">
			<h2 id="sec-practise" class="band">Practise</h2>
			{#if trainer}
				{#key path.job}<TrainerPathLead {trainer} job={path.job} />{/key}
			{/if}
			{#if drills.length || needs.courses.length}
				<Card pad="flush" label="Drills and courses for {path.label}">
					<ul class="ui-list">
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

		<section class="job-sec stack" class:on={view === 'guides'} aria-labelledby="sec-guides">
			<h2 id="sec-guides" class="band">Guides</h2>
			{#if jobGuides.length}
				<Card
					pad="flush"
					label="{path.label} guides"
					link={{ href: `/my/learn/library?kind=guide&job=${path.job}`, label: 'All of them' }}
				>
					<ul class="ui-list">
						{#each jobGuides as g (g.slug)}
							<ListRow title={g.title} href="/wiki/{g.slug}" sem="guides" />
						{/each}
					</ul>
				</Card>
			{:else}
				<p class="more-link">No guides for this job yet. <a href="/wiki">Browse every guide</a>.</p>
			{/if}
		</section>

		<section class="job-sec stack" class:on={view === 'wrong'} aria-labelledby="sec-wrong">
			<h2 id="sec-wrong" class="band">If something goes wrong</h2>
			<Card pad="flush" label="{path.label}: if something goes wrong">
				<ul class="ui-list">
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

		{#snippet aside()}
			<Card title={path.title} job={path.tone as Tone}>
				{#snippet action()}
					{#if can(page.data.myRoles, 'training.edit')}
						<EditThis href="/admin/paths/{path.job}" />
					{/if}
				{/snippet}
				<div class="pa-row">
					<Ring
						value={needs.done}
						max={needs.total}
						label="Steps done on the {path.label} path"
						unit="steps done"
						size={96}
						color="var(--{path.tone})"
					/>
					<div class="pa-words">
						<strong>{stepsLeftWords(needs.left)}</strong>
						<span class="pa-flex">
							The Training tab says:
							<Badge tone={levelTone(path.level)}>{path.level || 'Not filled in yet'}</Badge>
						</span>
					</div>
				</div>
				{#if needs.next}
					<p class="pa-text"><span>Next:</span> {needs.next.title}</p>
				{/if}
				{#if needs.signOff}<p class="pa-text">{needs.signOff}</p>{/if}
			</Card>
		{/snippet}
	</PageAside>
</div>
