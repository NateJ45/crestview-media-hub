<script lang="ts">
	// "Add a step" (docs/DESIGN.md "Path editor"): the kind of step across the top, then the things
	// themselves, each with "Add". A pick puts the step at the end with words of its own ready
	// ("Read "Camera basics""), so nothing has to be typed; its row opens for other words.
	import {
		Button,
		Field,
		QuickRow,
		QuickRows,
		Segmented,
		Sheet
	} from '#lib/components/ui/index.js';
	import { guidesLike, type LessonGuide } from '#lib/course-lessons.js';
	import {
		courseStepFor,
		guideStepFor,
		sundaySteps,
		videoStepFor,
		type NewStep,
		type PathCourse
	} from '#lib/path-edit.js';
	import { siteName, type PathStep } from '#lib/training-paths.js';
	import { areaLabel } from '#lib/wiki/types.js';
	import type { TrainingJob } from '#lib/admin-info.js';

	let {
		open = $bindable(false),
		job,
		steps,
		guides,
		courses,
		videos,
		onadd
	}: {
		open?: boolean;
		job: TrainingJob;
		/** The path so far: what it uses already is not offered again. */
		steps: readonly PathStep[];
		guides: readonly LessonGuide[];
		courses: readonly PathCourse[];
		videos: readonly { href: string; title: string }[];
		onadd: (s: NewStep) => void;
	} = $props();

	const KINDS = [
		{ value: 'guide', label: 'Guide' },
		{ value: 'video', label: 'Video' },
		{ value: 'course', label: 'Course' },
		{ value: 'sunday', label: 'On a Sunday' }
	];
	let kind = $state('guide');
	let words = $state('');
	let address = $state('');
	let wrong = $state('');
	$effect(() => {
		if (open) return;
		kind = 'guide';
		words = address = wrong = '';
	});
	const used = $derived(new Set(steps.map((s) => s.ref)));
	const freeGuides = $derived(
		guides.filter(
			(g) =>
				(g.stand === 'live' || g.stand === 'changes') && g.area !== 'course' && !used.has(g.slug)
		)
	);
	const found = $derived(guidesLike(freeGuides, words));
	const freeCourses = $derived(courses.filter((c) => c.live && !used.has(c.slug)));
	const freeVideos = $derived(videos.filter((v) => !used.has(v.href)));

	function add(s: NewStep) {
		onadd(s);
		open = false;
	}
	function addAddress(e: SubmitEvent) {
		e.preventDefault();
		const href = address.trim();
		if (!siteName(href) || !href.startsWith('https://')) {
			wrong = 'Paste the whole address. It starts with https://';
			document.getElementById('step-address')?.focus();
			return;
		}
		add(videoStepFor({ href, title: '' }));
	}
</script>

{#snippet one(s: NewStep, label: string, line: string)}
	<QuickRow {label}>
		{#snippet sub()}{line}{/snippet}
		<Button type="button" size="sm" variant="secondary" icon="plus" onclick={() => add(s)}>
			Add<span class="visually-hidden">: {label}</span>
		</Button>
	</QuickRow>
{/snippet}

<Sheet bind:open title="Add a step">
	<div class="stack">
		<Segmented name="step-kind" legend="What kind of step" options={KINDS} bind:value={kind} />
		{#if kind === 'guide'}
			<Field
				id="step-guide"
				type="search"
				icon="search"
				label="Find a guide"
				bind:value={words}
				autocomplete="off"
			/>
			{#if found.length}
				<QuickRows title="Guides" aside={words.trim() ? `${found.length} like that` : undefined}>
					{#each found as g (g.id)}
						{@render one(guideStepFor(g), g.title, areaLabel(g.area))}
					{/each}
				</QuickRows>
			{:else}
				<p class="adm-muted" role="status">No guide is about that yet.</p>
			{/if}
		{:else if kind === 'video'}
			{#if freeVideos.length}
				<QuickRows title="Videos for this job">
					{#each freeVideos as v (v.href)}
						{@render one(videoStepFor(v), v.title, siteName(v.href) ?? '')}
					{/each}
				</QuickRows>
			{/if}
			<form class="address" onsubmit={addAddress}>
				<Field
					id="step-address"
					label={freeVideos.length ? 'Or the address of another video' : 'The address of the video'}
					bind:value={address}
					inputmode="url"
					placeholder="https://"
					autocomplete="off"
					error={wrong}
				/>
				<Button type="submit" variant="secondary" icon="plus">Add it</Button>
			</form>
		{:else if kind === 'course'}
			{#if freeCourses.length}
				<QuickRows title="Courses">
					{#each freeCourses as c (c.slug)}
						{@render one(courseStepFor(c), c.title, 'Ticks itself when they pass its exam')}
					{/each}
				</QuickRows>
			{:else}
				<p class="adm-muted">Every course that is published is in this path already.</p>
			{/if}
		{:else}
			<QuickRows title="A leader signs these off">
				{#each sundaySteps(job) as s (s.kind)}
					{@render one(s, s.title, `Makes them ${s.level}`)}
				{/each}
			</QuickRows>
		{/if}
	</div>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Close</Button>
	{/snippet}
</Sheet>

<style>
	.address {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
	}
	.address > :global(:first-child) {
		width: 100%;
	}
</style>
