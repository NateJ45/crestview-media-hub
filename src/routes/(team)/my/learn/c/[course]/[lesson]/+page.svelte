<script lang="ts">
	// A lesson to read: where you are in the course, the text, any Churchfront videos, then one
	// lead button that marks it done and moves on (to the next lesson, or the exam). Phone first
	// (wave 2.4): back to the course, ONE progress readout (the sticky reading line; the lessons
	// bar is for wide screens), "On this page" folded above the text, and the page's one docked
	// `ActionBar` (`LessonFoot`), which a lesson check's stepper borrows while it is on screen.
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import ChurchfrontLinks from '#lib/components/courses/ChurchfrontLinks.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import LessonCheck from '#lib/components/courses/LessonCheck.svelte';
	import LessonFoot from '#lib/components/courses/LessonFoot.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import UpNext from '#lib/components/courses/UpNext.svelte';
	import type { StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import { spyAfterRender } from '#lib/heading-spy.js';
	import ReadingTrack from '#lib/components/wiki/ReadingTrack.svelte';
	import TrainerAsideLink from '#lib/components/trainers/TrainerAsideLink.svelte';
	import {
		Button,
		Card,
		PageAside,
		PageHeader,
		ProgressBar,
		Ring
	} from '#lib/components/ui/index.js';
	import { contentsOf, lessonAside, worthContents } from '#lib/page-aside.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const l = $derived(data.lesson);
	// Home's "Pick up where you left off": the lesson and its check are one place.
	onMount(() => markResume({ kind: 'lesson', course: data.course.slug, lesson: data.lesson.id }));
	const base = $derived(`/my/learn/c/${data.course.slug}`);
	const marked = $derived(form && 'marked' in form ? (form.marked ?? null) : null);
	// The lesson is done once a check is passed here, before the page data says so.
	const done = $derived(l.done || marked?.passed === true);
	/** A phone's lesson check on screen: its stepper buttons for the docked bar. */
	let checkBar = $state<StepperBar | null>(null);
	const headings = $derived(contentsOf(data.doc.headings));
	// The section on screen, marked in "On this page" (heading-spy.ts).
	$effect(() =>
		spyAfterRender(
			headings.map((h) => h.id),
			(id) => (wikiUi.activeHeading = id)
		)
	);
	const where = $derived(
		lessonAside({ n: l.n, of: l.of, done: data.doneCount, hasNext: !!data.next })
	);
</script>

<Seo title={`${l.title} · ${data.course.title}`} noindex />

<div class="page-wrap page-col">
	<PageAside measure="40rem" label="Your progress in this course">
		<PageHeader
			serif
			title={l.title}
			lede={l.summary || undefined}
			back={{ href: base, label: data.course.title }}
		>
			{#snippet meta()}
				<span>Lesson {l.n} of {l.of}, about {l.minutes} min</span>
			{/snippet}
			{#snippet actions()}
				{#if can(page.data.myRoles, 'training.edit')}
					<EditThis href="/admin/courses/{data.course.slug}" />
				{/if}
			{/snippet}
		</PageHeader>

		{#if data.justDone}
			<LessonDone n={data.justDone} done={data.doneCount} total={l.of} />
		{:else}
			<!-- Wide screens only: on a phone the sticky reading line is the one progress readout. -->
			<div class="pa-beside-only">
				<ProgressBar value={data.doneCount} max={l.of} label="Lessons done in this course" />
			</div>
		{/if}

		{#if worthContents(headings)}
			<details class="otp pa-folded-only">
				<summary>On this page</summary>
				<OnThisPage {headings} />
			</details>
		{/if}

		<article id="lesson-body">
			<ReadingTrack page={l.pageId} course={data.course.slug} reading={data.reading}>
				<GuideBody
					doc={data.doc}
					pageKey={l.pageId}
					tickPrefix="cv-lesson-ticks"
					sizes={data.sizes}
				/>
			</ReadingTrack>
		</article>

		{#if l.links.length}<ChurchfrontLinks links={l.links} />{/if}

		{#if data.check}
			<CheckingNote show={data.beingChecked} />
			<LessonCheck
				check={data.check}
				{marked}
				done={l.done}
				note="Lesson {l.n} of {l.of}"
				bind:bar={checkBar}
				message={form && 'message' in form && !('ok' in form) ? form.message : ''}
			/>
		{/if}

		{#if form?.message && 'ok' in form && !form.ok}
			<p class="note-bad" role="alert">{form.message}</p>
		{/if}

		<LessonFoot
			{base}
			{done}
			next={data.next}
			prev={data.prev}
			n={l.n}
			of={l.of}
			hasCheck={!!data.check}
			stepper={checkBar}
		/>

		<UpNext {base} lessons={data.upNext.lessons} quiz={data.upNext.quiz} />

		{#snippet aside()}
			<!-- Beside the text only: folded under it, the docked bar does this card's job. -->
			<div class="pa-beside-only">
				<Card title="This course" pad="md">
					<div class="pa-row">
						<Ring
							value={where.value}
							max={where.max}
							label="Lessons done in {data.course.title}"
							unit="lessons done"
							size={84}
						/>
						<p class="pa-words">
							<strong>{where.where}</strong>
							<span>{data.course.title}</span>
							<span>About {l.minutes} min</span>
						</p>
					</div>
					<div class="pa-acts">
						{#if where.next === 'lesson' && data.next}
							<Button variant="secondary" full iconEnd="arrow-right" href="{base}/{data.next.id}">
								Next: lesson {data.next.n}
							</Button>
						{:else if where.next === 'quiz'}
							<Button variant="secondary" full iconEnd="arrow-right" href="{base}/quiz">
								On to the quiz
							</Button>
						{/if}
						<Button variant="quiet" full href={base}>All lessons</Button>
					</div>
				</Card>
			</div>
			{#if data.trainer}<TrainerAsideLink id={data.trainer} />{/if}
			{#if worthContents(headings)}
				<div class="pa-beside-only">
					<Card title="On this page" pad="flush">
						<OnThisPage {headings} />
					</Card>
				</div>
			{/if}
		{/snippet}
	</PageAside>
</div>

<style>
	/* "On this page", folded above the text when the aside is under it. */
	.otp {
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.otp summary {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--card-pad);
		border-radius: var(--r-lg);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.otp summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
	article {
		/* "Read that part again" lands with the top of the text clear of the rail. */
		scroll-margin-top: calc(var(--rail-top) + var(--s-4));
	}
</style>
