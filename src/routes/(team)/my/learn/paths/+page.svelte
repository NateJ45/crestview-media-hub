<script lang="ts">
	// Your learning path for one job at a time: pick the job, how far along you are, then
	// the steps with the next one lifted. You tick guides and videos; Sunday steps are signed off.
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
	import { Badge, Button, Card, PageAside, Ring } from '#lib/components/ui/index.js';
	import DeskPathLead from '#lib/components/academy/DeskPathLead.svelte';
	import { mayOpenDesk } from '#lib/desk-entry.js';
	import { deskTrainerChecked } from '#lib/content/desk-controls.js';
	import { pathNeeds, stepsLeftWords } from '#lib/page-aside.js';
	import { can } from '#lib/capabilities.js';
	import { drillHref, drillsForPath } from '#lib/practice/drills.js';
	import { page } from '$app/state';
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
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
</script>

<Seo title="Job paths" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		lede="One job at a time, in small steps. Tick the guides and videos as you go; a coordinator signs off the Sundays. Sound starts at the sound desk trainer."
	>
		{#snippet actions()}
			{#if data.formsInApp}
				<Button href="/my/training" variant="secondary">Tell us what you can do</Button>
			{/if}
		{/snippet}
	</AcademyHeader>

	<div class="jobs" data-tour="path-jobs">
		<PathPicker paths={data.paths} bind:value={job} />
	</div>

	<PageAside first label="This path at a glance">
		{#if form?.message}
			<p class={form.ok ? 'note-good' : 'note-bad'} role="status">{form.message}</p>
		{/if}

		<!-- Sound starts at the desk: the trainer's modes, above the steps (DESIGN.md "Ways into
		     the sound desk"). Behind the trainer's own capability. -->
		{#if path.job === 'sound' && mayOpenDesk(page.data.myRoles)}
			<DeskPathLead checked={deskTrainerChecked} />
		{/if}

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
							<Button type="submit" variant="quiet" busy={busy === s.id}>Take the tick off</Button>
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

		{#snippet aside()}
			<Card title={path.title} job={path.tone as Tone}>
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
				{#if can(page.data.myRoles, 'practice.play') && drillsForPath(path.job).length}
					<div class="pa-links">
						<p class="pa-with">Warm up, if you like</p>
						<ul>
							{#each drillsForPath(path.job) as d (d.id)}
								<li><a href={drillHref(d)}>{d.title}</a></li>
							{/each}
						</ul>
					</div>
				{/if}

				{#if path.job === 'pro' && can(page.data.myRoles, 'practice.play')}
					<div class="pa-links">
						<p class="pa-with">Practise away from the booth</p>
						<ul>
							<li><a href="/my/learn/slides">Slides, a practice version</a></li>
						</ul>
					</div>
				{/if}
				{#if (path.job === 'stream' || path.job === 'camera') && can(page.data.myRoles, 'practice.play')}
					<div class="pa-links">
						<p class="pa-with">Practise the stream</p>
						<ul>
							<li>
								<a href="/my/learn/stream{path.job === 'camera' ? '?mode=try&part=shots' : ''}">
									{path.job === 'camera'
										? 'Choosing shots, on a practice screen'
										: 'Going live, on a practice screen'}
								</a>
							</li>
						</ul>
					</div>
				{/if}
				{#if needs.courses.length}
					<div class="pa-links">
						<p class="pa-with">Courses on this path</p>
						<ul>
							{#each needs.courses as c (c)}
								<li>
									<a href="/my/learn/c/{c}">
										{data.courses.find((x) => x.slug === c)?.title ?? 'The course'}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</Card>
		{/snippet}
	</PageAside>
</div>
