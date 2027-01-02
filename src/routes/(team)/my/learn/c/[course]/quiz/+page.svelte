<script lang="ts">
	// The final exam: one question at a time with the buttons in the docked bar (`Quiz`); with no
	// script every question on one page and one submit. After submitting: the result card (the
	// XP inside it on a pass), what to read again on a miss, then each question with the right
	// answer and why. Not passing yet is calm (neutral), never red; you can go again straight away.
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import Seo from '#lib/components/Seo.svelte';
	import Quiz from '#lib/components/courses/Quiz.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import LessonDone from '#lib/components/courses/LessonDone.svelte';
	import { PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import { screenShift } from '#lib/screen-centre.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// "Lesson n done" is for arriving; once the exam has been marked it never comes back on a retry.
	let tried = $state(false);
	$effect(() => {
		if (form && 'marked' in form) tried = true;
	});
	// Home's "Pick up where you left off": the server ignores it once the exam is passed.
	onMount(() => markResume({ kind: 'exam', course: data.course.slug }));
	const q = $derived(data.quiz);
	const base = $derived(`/my/learn/c/${data.course.slug}`);
	const marked = $derived(form && 'marked' in form ? (form.marked ?? null) : null);
	const asked = $derived(form && 'asked' in form ? (form.asked ?? null) : null);
	const lede = $derived(
		(q.pool > q.questions.length
			? `${q.questions.length} questions from ${q.pool}.`
			: `${q.questions.length} questions.`) +
			` ${q.passMark}% passes. No timer, take it as often as you like.` +
			(!data.passed && data.best !== null ? ` Your best so far: ${data.best}%.` : '')
	);
</script>

<Seo title={`Final exam · ${data.course.title}`} noindex />

<div class="page-wrap page-col narrow screen-centre" use:screenShift={'margins'}>
	<!-- One line under the title (a meta beside a lede wrapped onto a stray line on a phone). -->
	{#snippet before()}<StatusChip state="state-done" label="Passed before" />{/snippet}
	<PageHeader
		title="Final exam"
		{lede}
		back={{ href: base, label: data.course.title }}
		meta={data.passed ? before : undefined}
	/>

	<CheckingNote show={data.beingChecked} />

	{#if data.justDone && !tried}
		<LessonDone n={data.justDone.n} done={data.justDone.done} total={data.justDone.total} toQuiz />
	{/if}

	<Quiz
		quiz={q}
		drawId={data.drawId}
		{asked}
		{base}
		{marked}
		xp={form && 'xp' in form ? (form.xp ?? 0) : 0}
		look={form && 'look' in form ? (form.look ?? []) : []}
		next={form && 'next' in form ? (form.next ?? null) : null}
		message={form && 'message' in form ? form.message : ''}
		onagain={() => {
			tried = true;
			form = null;
		}}
	/>
</div>
