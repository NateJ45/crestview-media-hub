<script lang="ts">
	// A lesson to read: where you are in the course, the text, any Churchfront videos, then one
	// lead button that marks it done and moves on (to the next lesson, or the quiz).
	import Seo from '#lib/components/Seo.svelte';
	import CourseCrumb from '#lib/components/courses/CourseCrumb.svelte';
	import ChurchfrontLinks from '#lib/components/courses/ChurchfrontLinks.svelte';
	import LessonFoot from '#lib/components/courses/LessonFoot.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import { PageHeader, ProgressBar } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const l = $derived(data.lesson);
	const base = $derived(`/my/learn/c/${data.course.slug}`);
</script>

<Seo title={`${l.title} · ${data.course.title}`} noindex />

<div class="page-wrap page-col narrow">
	<PageHeader title={l.title} lede={l.summary || undefined}>
		{#snippet meta()}
			<CourseCrumb href={base} label={data.course.title}>
				<span>Lesson {l.n} of {l.of}, about {l.minutes} min</span>
			</CourseCrumb>
		{/snippet}
	</PageHeader>

	{#if data.justDone}
		<LessonDone n={data.justDone} done={data.doneCount} total={l.of} />
	{:else}
		<ProgressBar value={data.doneCount} max={l.of} label="Lessons done in this course" />
	{/if}

	<article>
		<GuideBody doc={data.doc} pageKey={l.pageId} tickPrefix="cv-lesson-ticks" sizes={data.sizes} />
	</article>

	{#if l.links.length}<ChurchfrontLinks links={l.links} />{/if}

	{#if form?.message && !form.ok}
		<p class="note-bad" role="alert">{form.message}</p>
	{/if}

	<LessonFoot {base} done={l.done} next={data.next} prev={data.prev} />
</div>
