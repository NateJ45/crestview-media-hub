<script lang="ts">
	// A lesson to read: where you are in the course, the text, any Churchfront videos, then one
	// lead button that marks it done and moves on (to the next lesson, or the quiz).
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import CourseCrumb from '#lib/components/courses/CourseCrumb.svelte';
	import ChurchfrontLinks from '#lib/components/courses/ChurchfrontLinks.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import LessonCheck from '#lib/components/courses/LessonCheck.svelte';
	import LessonFoot from '#lib/components/courses/LessonFoot.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import UpNext from '#lib/components/courses/UpNext.svelte';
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
	const afterCheck = $derived({
		href: data.next ? `${base}/${data.next.id}?done=${l.n}` : `${base}/quiz?done=${l.n}`,
		label: data.next ? 'Next lesson' : 'On to the final exam'
	});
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
		<PageHeader serif title={l.title} lede={l.summary || undefined}>
			{#snippet meta()}
				<CourseCrumb href={base} label={data.course.title}>
					<span>Lesson {l.n} of {l.of}, about {l.minutes} min</span>
				</CourseCrumb>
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
			<ProgressBar value={data.doneCount} max={l.of} label="Lessons done in this course" />
		{/if}

		<article>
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
				next={afterCheck}
				message={form && 'message' in form && !('ok' in form) ? form.message : ''}
			/>
		{/if}

		{#if form?.message && 'ok' in form && !form.ok}
			<p class="note-bad" role="alert">{form.message}</p>
		{/if}

		<LessonFoot {base} done={l.done} next={data.next} prev={data.prev} hasCheck={!!data.check} />

		<UpNext {base} lessons={data.upNext.lessons} quiz={data.upNext.quiz} />

		{#snippet aside()}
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
			{#if data.trainer}<TrainerAsideLink id={data.trainer} />{/if}
			{#if worthContents(headings)}
				<Card title="On this page" pad="flush">
					<OnThisPage {headings} />
				</Card>
			{/if}
		{/snippet}
	</PageAside>
</div>
