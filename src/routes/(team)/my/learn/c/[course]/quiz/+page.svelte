<script lang="ts">
	// The quiz: every question on one page, a count of how many you have answered, one submit.
	// After submitting: your score in words, then each question with the right answer and why.
	// Not passing yet is calm (neutral), never red; you can go again straight away.
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import Seo from '#lib/components/Seo.svelte';
	import CourseCrumb from '#lib/components/courses/CourseCrumb.svelte';
	import Quiz from '#lib/components/courses/Quiz.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import XpEarned from '#lib/components/game/XpEarned.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import { Badge, PageHeader } from '#lib/components/ui/index.js';
	import { screenShift } from '#lib/screen-centre.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// Home's "Pick up where you left off": the server ignores it once the exam is passed.
	onMount(() => markResume({ kind: 'exam', course: data.course.slug }));
	const q = $derived(data.quiz);
	const base = $derived(`/my/learn/c/${data.course.slug}`);
	const marked = $derived(form && 'marked' in form ? (form.marked ?? null) : null);
	const asked = $derived(form && 'asked' in form ? (form.asked ?? null) : null);
	const lede = $derived(
		(q.pool > q.questions.length
			? `${q.questions.length} questions drawn from a pool of ${q.pool}.`
			: `${q.questions.length} questions.`) +
			` ${q.passMark}% to pass. Take it as often as you like; your best score counts.`
	);
</script>

<Seo title={`Final exam · ${data.course.title}`} noindex />

<div class="page-wrap page-col narrow screen-centre" use:screenShift={'margins'}>
	<PageHeader title="Final exam" {lede}>
		{#snippet meta()}
			{#if data.passed}
				<CourseCrumb href={base} label={data.course.title}>
					<Badge tone="ok">Passed before</Badge>
				</CourseCrumb>
			{:else if data.best !== null}
				<CourseCrumb href={base} label={data.course.title}>
					<span>Best so far {data.best}%</span>
				</CourseCrumb>
			{:else}
				<CourseCrumb href={base} label={data.course.title} />
			{/if}
		{/snippet}
	</PageHeader>

	<CheckingNote show={data.beingChecked} />

	{#if data.justDone && !marked}
		<LessonDone n={data.justDone.n} done={data.justDone.done} total={data.justDone.total} toQuiz />
	{/if}

	{#if marked?.passed && form && 'xp' in form && form.xp}
		<XpEarned points={form.xp} note="for passing this quiz" />
	{/if}

	<Quiz
		quiz={q}
		drawId={data.drawId}
		{asked}
		{base}
		{marked}
		message={form && 'message' in form ? form.message : ''}
		onagain={() => (form = null)}
	/>
</div>
