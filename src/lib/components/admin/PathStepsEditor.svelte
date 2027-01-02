<script lang="ts">
	// The steps of one job's learning path, in order: a row says what to do and what it opens, and
	// folds its form away (`courses/FoldItem`, as in the course editor). "Add a step" picks the thing
	// itself and the words follow. It edits `steps` in place; the page owns saving, so opening a
	// guide's words asks the page first (`onwords`).
	import { tick } from 'svelte';
	import FoldItem from '#lib/components/courses/FoldItem.svelte';
	import { Button, Card, EmptyState, Field, StatusChip } from '#lib/components/ui/index.js';
	import { GAP_WORDS, stepGap, stepOpens, type NewStep, type PathCourse } from '#lib/path-edit.js';
	import { toast } from '#lib/toast.svelte.js';
	import { STEP_INFO, STEP_KINDS, signedOff, type PathStep } from '#lib/training-paths.js';
	import type { LessonGuide } from '#lib/course-lessons.js';
	import type { TrainingJob } from '#lib/admin-info.js';
	import PathStepAdd from './PathStepAdd.svelte';

	let {
		steps = $bindable(),
		job,
		guides,
		courses,
		videos,
		wordsAt,
		onwords
	}: {
		steps: PathStep[];
		job: TrainingJob;
		guides: LessonGuide[];
		courses: PathCourse[];
		videos: { href: string; title: string }[];
		/** Where a guide's words are changed; null for somebody who may not change that one. */
		wordsAt: (g: LessonGuide) => string | null;
		/** Pressed on the way there: the page keeps what is not saved yet first. */
		onwords: (e: MouseEvent, href: string) => void;
	} = $props();

	const MAX = 20;
	let openStep = $state<Record<string, boolean>>({});
	let adding = $state(false);
	const guideOf = (s: PathStep) =>
		s.kind === 'guide' ? guides.find((g) => g.slug === s.ref) : undefined;
	/** A guide somebody can open, and the one the step has now. */
	const guideChoices = (s: PathStep) => [
		{ value: '', label: 'The guides for this job' },
		...guides
			.filter((g) => g.stand === 'live' || g.stand === 'changes' || g.slug === s.ref)
			.map((g) => ({ value: g.slug, label: g.title })),
		...(s.ref && !guides.some((g) => g.slug === s.ref)
			? [{ value: s.ref, label: `${s.ref} (not there any more)` }]
			: [])
	];
	const courseChoices = (s: PathStep) => [
		{ value: '', label: 'Choose a course' },
		...courses
			.filter((c) => c.live || c.slug === s.ref)
			.map((c) => ({ value: c.slug, label: c.title }))
	];

	function add(s: NewStep) {
		const id = `${s.kind}-${Math.random().toString(36).slice(2, 7)}`;
		steps.push({ id, kind: s.kind, title: s.title, ref: s.ref });
		toast.show({
			message: `${s.title} is step ${steps.length}.`,
			tone: 'ok',
			undo: () => {
				const i = steps.findIndex((x) => x.id === id);
				if (i >= 0) steps.splice(i, 1);
			}
		});
		void tick().then(() =>
			document.getElementById(`path-step-${id}`)?.scrollIntoView({ block: 'nearest' })
		);
	}
	function takeOut(i: number) {
		const gone = steps[i];
		steps.splice(i, 1);
		toast.show({
			message: `Step ${i + 1} is out of the path. Ticks people have for it are kept.`,
			tone: 'ok',
			undo: () => void steps.splice(Math.min(i, steps.length), 0, gone)
		});
	}
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= steps.length) return;
		[steps[i], steps[j]] = [steps[j], steps[i]];
	}
	/** Another kind of step opens another sort of thing: what it opened before goes. */
	function kindChanged(s: PathStep) {
		s.ref = '';
	}
</script>

<Card tour="path-edit-steps" title="Steps" figure={steps.length || undefined}>
	{#if steps.length}
		<ol class="steps">
			{#each steps as s, i (s.id)}
				{@const gap = stepGap(s, guides, courses)}
				{@const g = guideOf(s)}
				{@const words = g ? wordsAt(g) : null}
				<li id="path-step-{s.id}">
					<FoldItem
						n={i + 1}
						title={s.title}
						empty="Say what to do"
						meta={stepOpens(s, guides, courses)}
						noun="step"
						bind:open={() => !!openStep[s.id], (v) => (openStep[s.id] = v)}
						first={i === 0}
						last={i === steps.length - 1}
						onup={() => move(i, -1)}
						ondown={() => move(i, 1)}
						onremove={() => takeOut(i)}
					>
						{#snippet marks()}
							{#if gap && !(gap === 'none' && s.kind === 'guide')}
								<StatusChip
									label={GAP_WORDS[gap]}
									tone="neutral"
									icon={gap === 'draft' ? 'edit' : 'alert'}
									variant="text"
								/>
							{/if}
						{/snippet}
						{#snippet action()}
							{#if g && words}
								<Button
									size="sm"
									variant="quiet"
									icon="edit"
									href={words}
									onclick={(e: MouseEvent) => onwords(e, words)}
								>
									Edit the words<span class="visually-hidden">: {g.title}</span>
								</Button>
							{/if}
						{/snippet}
						<div class="form">
							<Field
								id="title-{s.id}"
								label="What to do"
								bind:value={steps[i].title}
								maxlength={120}
							/>
							<div class="pair">
								<Field
									type="select"
									id="kind-{s.id}"
									label="Kind of step"
									bind:value={steps[i].kind}
									onchange={() => kindChanged(steps[i])}
									options={STEP_KINDS.map((k) => ({ value: k, label: STEP_INFO[k].label }))}
								/>
								{#if s.kind === 'guide'}
									<Field
										type="select"
										id="ref-{s.id}"
										label="What it opens"
										bind:value={steps[i].ref}
										options={guideChoices(s)}
									/>
								{:else if s.kind === 'course'}
									<Field
										type="select"
										id="ref-{s.id}"
										label="Which course"
										bind:value={steps[i].ref}
										options={courseChoices(s)}
									/>
								{:else if s.kind === 'video'}
									<Field
										id="ref-{s.id}"
										label="The address of the video"
										bind:value={steps[i].ref}
										list="path-videos"
										placeholder="https://"
										inputmode="url"
									/>
								{/if}
							</div>
							{#if signedOff(s.kind)}
								<p class="adm-muted">
									A leader signs this one off in Team training. That makes them {s.kind === 'alone'
										? 'Trained'
										: 'Learning'}.
								</p>
							{/if}
						</div>
					</FoldItem>
				</li>
			{/each}
		</ol>
		<datalist id="path-videos">
			{#each videos as v (v.href)}<option value={v.href}>{v.title}</option>{/each}
		</datalist>
		<div class="add">
			<Button
				type="button"
				variant="secondary"
				icon="plus"
				onclick={() => (adding = true)}
				disabled={steps.length >= MAX}
			>
				Add a step
			</Button>
		</div>
	{:else}
		<EmptyState title="No steps yet" icon="list">
			A guide to read, a video, a course, then a Sunday beside somebody.
			{#snippet action()}
				<Button type="button" icon="plus" onclick={() => (adding = true)}>
					Add the first step
				</Button>
			{/snippet}
		</EmptyState>
	{/if}
</Card>

<PathStepAdd bind:open={adding} {job} {steps} {guides} {courses} {videos} onadd={add} />

<style>
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	li {
		min-width: 0;
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--s-3);
	}
	.add {
		margin-top: var(--s-3);
	}
</style>
