<script lang="ts">
	// A lesson to read: where you are in the course, the text, any Churchfront videos, then one
	// lead button that marks it done and moves on (to the next lesson, or the quiz).
	import Seo from '#lib/components/Seo.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import CourseCrumb from '#lib/components/courses/CourseCrumb.svelte';
	import ChurchfrontLinks from '#lib/components/courses/ChurchfrontLinks.svelte';
	import LessonFoot from '#lib/components/courses/LessonFoot.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import UpNext from '#lib/components/courses/UpNext.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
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
	const base = $derived(`/my/learn/c/${data.course.slug}`);
	const headings = $derived(contentsOf(data.doc.headings));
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
			<GuideBody
				doc={data.doc}
				pageKey={l.pageId}
				tickPrefix="cv-lesson-ticks"
				sizes={data.sizes}
			/>
		</article>

		{#if l.links.length}<ChurchfrontLinks links={l.links} />{/if}

		{#if form?.message && !form.ok}
			<p class="note-bad" role="alert">{form.message}</p>
		{/if}

		<LessonFoot {base} done={l.done} next={data.next} prev={data.prev} />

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
