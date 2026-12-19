<script lang="ts">
	// Courses, one kind of Academy editing: one toolbar (the kind menu, counted views, then a search
	// that filters as you type) over a table. Each row says where the course stands for learners
	// (Live, Draft, Changes not published) and how many of its questions a person has still to
	// check, and opens its editor. Archived courses are a view, each with "Bring back". "New course"
	// is the page's header button (it opens CourseStartSheet).
	import type { Snippet } from 'svelte';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		ViewMenu,
		Button,
		DataTable,
		EmptyState,
		Field,
		StatusChip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import RowArchive from '#lib/components/content/RowArchive.svelte';
	import { fmtAgo } from '#lib/admin-format.js';
	import type { CoursesData } from '#lib/server/academy-editing-read.js';
	import { plural } from './words.js';

	let {
		data,
		result,
		canCheck,
		lead
	}: {
		data: CoursesData;
		result: { ok?: boolean; message?: string } | null;
		/** May this person check questions (`courses.review`): then the waiting ones link to them. */
		canCheck: boolean;
		/** The page's kind menu, first in the toolbar. */
		lead: Snippet;
	} = $props();

	const STANDING = {
		live: 'state-live',
		changes: 'state-unpublished',
		draft: 'state-draft',
		archived: 'state-archived'
	} as const;

	type Row = (typeof data.items)[number];
	type View = 'all' | 'drafts' | 'checking' | 'archived';
	let view = $state<View>('all');
	let query = $state('');
	const notLive = (c: Row) => c.state === 'draft' || c.state === 'changes';
	const counts = $derived({
		all: data.items.length,
		drafts: data.items.filter(notLive).length,
		checking: data.items.filter((c) => c.waiting > 0).length,
		archived: data.archived.length
	});
	const inView = $derived(
		view === 'archived'
			? data.archived
			: view === 'drafts'
				? data.items.filter(notLive)
				: view === 'checking'
					? data.items.filter((c) => c.waiting > 0)
					: data.items
	);
	const q = $derived(query.trim().toLowerCase());
	const rows = $derived(q ? inView.filter((c) => c.title.toLowerCase().includes(q)) : inView);
	function clear() {
		query = '';
		view = 'all';
	}

	const columns: Column<Row>[] = [
		{ key: 'title', label: 'Course', role: 'primary', minWidth: '14rem' },
		{
			key: 'state',
			label: 'For learners',
			type: 'custom',
			value: (c) => c.state,
			role: 'status',
			minWidth: '11rem'
		},
		{
			key: 'size',
			label: 'What is in it',
			role: 'secondary',
			value: (c) => `${plural(c.lessons, 'lesson')}, ${plural(c.questions, 'exam question')}`,
			minWidth: '13rem'
		},
		{
			key: 'waiting',
			label: 'Being checked',
			type: 'custom',
			value: (c) => c.waiting,
			role: 'hide',
			minWidth: '9rem'
		},
		{
			key: 'edited',
			label: 'Last edited',
			role: 'meta',
			value: (c) => `${fmtAgo(c.editedAt)} by ${c.editedBy}`,
			minWidth: '12rem'
		},
		{ key: 'more', label: 'Actions', type: 'actions' }
	];
	const VIEW_WORDS: Record<View, string> = {
		all: 'All courses',
		drafts: 'Courses with words not published yet',
		checking: 'Courses with questions being checked',
		archived: 'Archived courses'
	};
	const toCheck = $derived(data.waiting > 0 && canCheck);
</script>

{#if result?.message && result.ok}<Notice>{result.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the courses">
	{#snippet start()}
		{@render lead()}
		<ViewMenu
			label="Status"
			options={[
				{ value: 'all', label: 'All', count: counts.all },
				...(counts.drafts || view === 'drafts'
					? [{ value: 'drafts', label: 'Not published yet', count: counts.drafts }]
					: []),
				...(counts.checking || view === 'checking'
					? [{ value: 'checking', label: 'Being checked', count: counts.checking }]
					: []),
				{ value: 'archived', label: 'Archived', count: counts.archived }
			]}
			value={view}
			onpick={(v) => (view = v as typeof view)}
		/>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search courses"
			hideLabel
			id="c-search"
			type="search"
			icon="search"
			placeholder="Search by title"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
	{#snippet trail()}
		{#if toCheck}
			<span class="from-640">
				<Button variant="secondary" icon="check" href="/admin/wiki?kind=questions">
					Check {plural(data.waiting, 'question')}
				</Button>
			</span>
		{/if}
	{/snippet}
</Toolbar>
{#if toCheck}
	<!-- On a phone the search keeps the row; the same button sits under it. -->
	<div class="below-640">
		<Button variant="secondary" icon="check" href="/admin/wiki?kind=questions">
			Check {plural(data.waiting, 'question')}
		</Button>
	</div>
{/if}

<DataTable
	{columns}
	{rows}
	rowKey={(c) => c.slug}
	caption={VIEW_WORDS[view]}
	href={(c) => (c.state === 'archived' ? undefined : `/admin/courses/${c.slug}`)}
	rowmenu={(c) =>
		c.state === 'archived'
			? [
					[
						{
							label: 'Bring back',
							icon: 'history',
							onselect: () => menuAction('?/unarchiveCourse', { slug: c.slug })
						}
					]
				]
			: null}
>
	{#snippet cell(c, col)}
		{#if col.key === 'state'}
			<StatusChip state={STANDING[c.state]} variant="text" />
		{:else if c.waiting}
			<StatusChip
				label={plural(c.waiting, 'question')}
				tone="neutral"
				icon="clock"
				variant="text"
			/>
		{:else}
			<span class="adm-meta">None</span>
		{/if}
	{/snippet}
	{#snippet actions(c)}
		<RowArchive
			base="/admin/courses"
			slug={c.slug}
			title={c.title}
			archived={c.state === 'archived'}
		/>
	{/snippet}
	{#snippet empty()}
		{#if q || (view !== 'all' && view !== 'archived')}
			<EmptyState kind="filtered" title="No course matches" onclear={clear}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else if view === 'archived'}
			<EmptyState title="Nothing is archived" icon="book">
				Archived courses wait here until you bring them back.
			</EmptyState>
		{:else}
			<EmptyState title="No courses yet" icon="book">
				Start one with New course. It stays a draft until you publish it.
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>
