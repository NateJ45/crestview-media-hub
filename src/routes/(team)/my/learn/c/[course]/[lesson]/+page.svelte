<script lang="ts">
	// A lesson to read: where you are in the course, the text, any Churchfront videos, then one
	// lead button that marks it done and moves on (to the next lesson, or the exam). Phone first
	// (wave 2.4): back to the course, ONE progress readout (the sticky reading line; the lessons
	// bar is for wide screens), "On this page" folded above the text, and the page's one docked
	// `ActionBar` (`LessonFoot`), which a lesson check's stepper borrows while it is on screen.
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { nextLessonHref, preloadWhenIdle } from '#lib/learn-preload.js';
	import { preloadData } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import SuggestFix from '#lib/components/feedback/SuggestFix.svelte';
	import ChurchfrontLinks from '#lib/components/courses/ChurchfrontLinks.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import ContentsFold from '#lib/components/courses/ContentsFold.svelte';
	import LessonCheck from '#lib/components/courses/LessonCheck.svelte';
	import LessonFoot from '#lib/components/courses/LessonFoot.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import CourseLessons from '#lib/components/courses/CourseLessons.svelte';
	import type { StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import { spyAfterRender } from '#lib/heading-spy.js';
	import ReadingTrack from '#lib/components/wiki/ReadingTrack.svelte';
	import TrainerAsideLink from '#lib/components/trainers/TrainerAsideLink.svelte';
	import EditArea from '#lib/components/wiki/EditArea.svelte';
	import EditingCard from '#lib/components/wiki/EditingCard.svelte';
	import EditLink from '#lib/components/wiki/EditLink.svelte';
	import { Card, PageAside, PageHeader } from '#lib/components/ui/index.js';
	import { withFrom } from '#lib/back-link.js';
	import { guideTeam } from '#lib/feedback.js';
	import { contentsOf, worthContents } from '#lib/page-aside.js';
	import { EditHere } from '#lib/wiki/edit-here.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const l = $derived(data.lesson);
	// Home's "Pick up where you left off": the lesson and its check are one place.
	onMount(() => markResume({ kind: 'lesson', course: data.course.slug, lesson: data.lesson.id }));
	const base = $derived(`/my/learn/c/${data.course.slug}`);
	const marked = $derived(form && 'marked' in form ? (form.marked ?? null) : null);
	// The lesson is done once a check is passed here, before the page data says so.
	const done = $derived(l.done || marked?.passed === true);
	// Once this lesson is done the next one is fetched in an idle moment, so "Next lesson" swaps
	// the text at once. Never before the tick (the copy would miss it) and never the exam.
	$effect(() =>
		preloadWhenIdle(
			nextLessonHref({ base, next: data.next, done, hasCheck: !!data.check, n: l.n }),
			preloadData
		)
	);
	// "Edit this lesson": its words become the writing area where they stand, and the check, the
	// links and the docked foot step aside until it is published or put back.
	const edit = new EditHere(() => ({
		id: l.pageId,
		what: 'lesson',
		full: withFrom(`/admin/wiki/${l.pageId}`, page.url.pathname),
		note: data.alsoGuide ? 'Also a guide in the library: both change' : undefined
	}));
	const lessonId = $derived(l.pageId);
	$effect(() => {
		void lessonId;
		edit.close();
	});
	onMount(() => void edit.arrive(data.canEdit));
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
</script>

<Seo title={`${l.title} · ${data.course.title}`} noindex />

<div class="page-wrap page-col">
	<PageAside measure="40rem" label="Your progress in this course">
		<PageHeader
			title={edit.words ? `Editing lesson ${l.n}` : l.title}
			lede={edit.words ? undefined : l.summary || undefined}
			back={{ href: base, label: data.course.title }}
			status="Lesson {l.n} of {l.of}, about {l.minutes} min"
		>
			{#snippet actions()}
				{#if !edit.words}
					{#if data.canEdit}<EditLink {edit} />{/if}
					{#if can(page.data.myRoles, 'training.edit')}
						<EditThis href="/admin/courses/{data.course.slug}" label="Edit the course" />
					{/if}
				{/if}
			{/snippet}
		</PageHeader>

		<!-- The sticky reading line is the page's one progress readout; the course's own meter is
		     the outline beside the text. -->
		<EditArea {edit}>
			{#if data.justDone}
				<LessonDone n={data.justDone} done={data.doneCount} total={l.of} />
			{/if}

			{#if worthContents(headings)}
				<ContentsFold {headings} />
			{/if}

			<article id="lesson-body" bind:this={edit.body}>
				<ReadingTrack page={l.pageId} course={data.course.slug} reading={data.reading}>
					<GuideBody
						doc={data.doc}
						pageKey={l.pageId}
						tickPrefix="cv-lesson-ticks"
						sizes={data.sizes}
					/>
				</ReadingTrack>
			</article>

			{#if !data.canEdit}
				<p class="fix">
					<SuggestFix
						doing={`Reading the lesson "${l.title}"`}
						about={`the lesson "${l.title}"`}
						team={guideTeam(data.course.job ? [data.course.job] : [])}
						what="lesson"
					/>
				</p>
			{/if}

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
		</EditArea>

		{#snippet aside()}
			{#if edit.words}
				<EditingCard {edit}>
					{#if data.alsoGuide}This lesson is also a guide in the library, so both change.{/if}
					Nobody's progress changes.
				</EditingCard>
			{/if}
			<!-- Beside the text only: the whole course as a path, the lesson on screen marked. On a
			     phone the header's back link and the docked bar do this card's job. -->
			<div class="pa-beside-only">
				<Card title="This course" link={{ href: base, label: 'Open' }} pad="flush">
					<CourseLessons
						meter={data.course.title}
						{base}
						lessons={data.outline.lessons}
						nextId={data.next?.id ?? null}
						passed={data.outline.exam.passed}
						questions={data.outline.exam.questions}
						passMark={data.outline.exam.passMark}
						current={l.id}
						compact
					/>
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
