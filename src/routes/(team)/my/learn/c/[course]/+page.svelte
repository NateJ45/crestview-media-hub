<script lang="ts">
	// A course's front page (polish 2026-12-05): one lead card (the next thing, the course's one
	// meter and one button, the facts beside it), then the outline: every lesson and the final
	// exam as one path. One lead button: start, carry on, take the exam or read it again.
	import Seo from '#lib/components/Seo.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import CourseLessons from '#lib/components/courses/CourseLessons.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import CourseProgressCard from '#lib/components/courses/CourseProgressCard.svelte';
	import { ActionBar, Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import { assignHref } from '#lib/learning-assign.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const c = $derived(data.course);
	const p = $derived(data.progress);
	const base = $derived(`/my/learn/c/${c.slug}`);
	const lead = $derived(
		p.passed
			? { href: `${base}/${data.lessons[0]?.id ?? ''}`, label: 'Read it again' }
			: p.nextId
				? { href: `${base}/${p.nextId}`, label: p.done ? 'Carry on' : 'Start the course' }
				: { href: `${base}/quiz`, label: 'Take the final exam' }
	);
	const current = $derived(data.lessons.find((l) => l.id === p.nextId) ?? null);
	const minutes = $derived(data.lessons.reduce((s, l) => s + l.minutes, 0));
	const lessons = $derived(data.lessons.map((l) => ({ ...l, done: !!l.doneAt })));
</script>

<Seo title={c.title} noindex />

<div class="page-wrap page-col">
	<PageHeader
		title={c.title}
		lede={c.summary}
		back={{ href: '/my/learn/library', label: 'Library' }}
	>
		{#snippet actions()}
			<!-- "Assign" opens Assigned learning on this course (learning.assign; DESIGN.md "Assigned learning"). -->
			{#if can(page.data.myRoles, 'learning.assign')}
				<Button variant="secondary" icon="route" href={assignHref('course', c.slug)}>Assign</Button>
			{/if}
			{#if can(page.data.myRoles, 'training.edit')}<EditThis href="/admin/courses/{c.slug}" />{/if}
		{/snippet}
	</PageHeader>

	<div class="stack">
		<CourseProgressCard
			progress={p}
			tone={c.tone}
			jobLabel={c.jobLabel}
			level={c.level}
			{minutes}
			{lead}
			lesson={current}
			quiz={{ questions: c.questions, pool: c.pool, passMark: c.passMark }}
			tries={data.tries.length}
		/>
		<CheckingNote show={c.beingChecked} />
		<Card title="Course outline" level={2} pad="flush">
			<CourseLessons
				{base}
				{lessons}
				nextId={p.nextId}
				passed={p.passed}
				questions={c.questions}
				pool={c.pool}
				passMark={c.passMark}
				best={p.best}
				tries={data.tries.length}
			/>
		</Card>
	</div>

	<!-- Under 1024px the course's one button docks here; from 1024px it stays in the lead card. -->
	<ActionBar primary={{ label: lead.label, href: lead.href }} desktop="hide" />
</div>
