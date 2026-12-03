<script lang="ts">
	// Courses as a list template: one row per course (state, lessons, questions, last edited)
	// opening its editor. "New course" asks for a title and address in a sheet, starts a draft
	// and opens the editor. Archived courses sit apart with "Bring back".
	import { enhance } from '$app/forms';
	import ArchivedCourses from '#lib/components/courses/ArchivedCourses.svelte';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let title = $state('');
	let slug = $state('');
	let starting = $state(false);
	let startOpen = $state(false);
	$effect(() => {
		if (form?.message && !form.ok) startOpen = true;
	});

	const stateWords = {
		live: { label: 'Published', tone: 'ok' },
		changes: { label: 'Published, changes not live yet', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' }
	} as const;

	type Row = (typeof data.items)[number];
	const words = (c: Row) => stateWords[c.state as keyof typeof stateWords];
	const columns: Column<Row>[] = [
		{ key: 'title', label: 'Course', role: 'primary' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			role: 'status',
			value: (c) => words(c).label,
			tone: (c) => words(c).tone
		},
		{ key: 'lessons', label: 'Lessons', type: 'number', role: 'meta' },
		{ key: 'questions', label: 'Questions', type: 'number', role: 'meta' },
		{
			key: 'waiting',
			label: 'Checks',
			role: 'secondary',
			value: (c) => (c.waiting ? `${c.waiting} waiting for a check` : '')
		},
		{
			key: 'edited',
			label: 'Last edited',
			role: 'detail',
			value: (c) => `${c.editedBy}, ${fmtAgo(c.editedAt)}`
		}
	];
	const status = $derived(
		`${data.items.length} ${data.items.length === 1 ? 'course' : 'courses'}${data.archived.length ? `, ${data.archived.length} archived` : ''}${data.waiting ? `, ${data.waiting} ${data.waiting === 1 ? 'question' : 'questions'} waiting for a check` : ''}. Published courses show on Learn.`
	);
</script>

<ContentList
	{status}
	rows={data.items}
	{columns}
	rowKey={(c) => c.slug}
	caption="Courses"
	href={(c) => `/admin/courses/${c.slug}`}
	searchLabel="Search courses"
	searchHint="Course title"
	searchText={(c) => c.title}
>
	{#snippet primary()}
		<Button variant="secondary" icon="check" href="/admin/training?view=courses">
			Who has passed
		</Button>
		<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New course</Button>
	{/snippet}
	{#snippet before()}
		{#if form?.message && form.ok}<p class="adm-saved" role="status">{form.message}</p>{/if}
		{#if data.waiting > 0}
			<p class="adm-muted"><a href="/admin/courses/review">Open the questions to check</a></p>
		{/if}
	{/snippet}
	{#snippet empty()}
		<EmptyState title="No courses yet" icon="book">
			Start one with New course. It stays a draft until you publish it.
		</EmptyState>
	{/snippet}
	{#snippet after()}
		{#if data.archived.length}<ArchivedCourses courses={data.archived} />{/if}
	{/snippet}
</ContentList>

<Sheet bind:open={startOpen} title="Start a course">
	<form
		id="course-start"
		method="POST"
		action="?/start"
		use:enhance={() => {
			starting = true;
			return async ({ update }) => {
				await update({ reset: false });
				starting = false;
			};
		}}
	>
		<div class="stack">
			<Field
				label="Course title"
				id="course-title"
				name="title"
				bind:value={title}
				hint="A few words, like: Running the livestream"
				error={form?.message ?? null}
			/>
			<Field
				label="Address (optional)"
				id="course-slug"
				name="slug"
				bind:value={slug}
				hint="Small letters and dashes. Left empty, it comes from the title. It cannot change later."
			/>
		</div>
	</form>
	{#snippet footer()}
		<Button type="submit" form="course-start" disabled={starting}>
			{starting ? 'Starting...' : 'Start the course'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (startOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>
