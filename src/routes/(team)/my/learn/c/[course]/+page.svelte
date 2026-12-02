<script lang="ts">
	// A course's front page: what it covers, the lessons in order with your ticks and the next
	// one lifted, then the quiz. One lead button: start, carry on, or take the quiz.
	import Seo from '#lib/components/Seo.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import CourseLessons from '#lib/components/courses/CourseLessons.svelte';
	import CourseCrumb from '#lib/components/courses/CourseCrumb.svelte';
	import CheckingNote from '#lib/components/courses/CheckingNote.svelte';
	import CourseFacts from '#lib/components/courses/CourseFacts.svelte';
	import CourseProgressCard from '#lib/components/courses/CourseProgressCard.svelte';
	import { Badge, Card, PageHeader } from '#lib/components/ui/index.js';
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
				: { href: `${base}/quiz`, label: 'Take the quiz' }
	);
	const current = $derived(data.lessons.find((l) => l.id === p.nextId) ?? null);
	const minutes = $derived(data.lessons.reduce((s, l) => s + l.minutes, 0));
</script>

<Seo title={c.title} noindex />

<div class="page-wrap page-col">
	<PageHeader title={c.title} lede={c.summary}>
		{#snippet meta()}
			<CourseCrumb href="/my/learn/library?kind=course" label="Academy courses">
				{#if c.jobLabel && c.tone}<Badge tone={c.tone}>{c.jobLabel}</Badge>{/if}
				<span>{c.level} · {data.lessons.length} lessons · about {minutes} min</span>
			</CourseCrumb>
		{/snippet}
		{#snippet actions()}
			{#if can(page.data.myRoles, 'training.edit')}<EditThis href="/admin/courses/{c.slug}" />{/if}
		{/snippet}
	</PageHeader>

	<CheckingNote show={c.beingChecked} />

	<div class="col-rail">
		<div class="stack">
			<CourseProgressCard
				progress={p}
				tone={c.tone}
				{lead}
				lesson={current}
				quiz={{ questions: c.questions, pool: c.pool, passMark: c.passMark }}
			/>
			<Card title="All lessons" level={2} pad="flush">
				<CourseLessons
					{base}
					lessons={data.lessons}
					nextId={p.nextId}
					passed={p.passed}
					questions={c.questions}
					pool={c.pool}
					passMark={c.passMark}
					tries={data.tries}
				/>
			</Card>
		</div>

		<div class="rail">
			<CourseFacts
				level={c.level}
				lessons={data.lessons.length}
				{minutes}
				jobLabel={c.jobLabel}
				tone={c.tone}
				questions={c.questions}
				pool={c.pool}
				passMark={c.passMark}
				best={p.best}
				tries={data.tries.length}
			/>
		</div>
	</div>
</div>
