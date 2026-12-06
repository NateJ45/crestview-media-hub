<script lang="ts">
	// Courses: one toolbar (counted views, then a search that filters as you type) over a
	// table. Each row says where the course stands for learners (Live, Draft, Changes not
	// published) and how many of its questions a person has still to check, and opens its
	// editor. "New course" asks for a title and address in a sheet, starts a draft and opens
	// the editor. Archived courses are a view, each with "Bring back".
	import { enhance } from '$app/forms';
	import { menuAction } from '#lib/forms/enhance.js';
	import { page } from '$app/state';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		StatusChip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { can } from '#lib/capabilities.js';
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

	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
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
	const status = $derived.by(() => {
		const waiting = [
			counts.drafts ? `${counts.drafts} with words not published yet` : '',
			data.waiting ? `${plural(data.waiting, 'question')} being checked` : ''
		].filter(Boolean);
		return `${plural(counts.all, 'course')}${waiting.length ? `: ${waiting.join(', ')}` : ', all published'}.`;
	});
	const VIEW_WORDS: Record<View, string> = {
		all: 'All courses',
		drafts: 'Courses with words not published yet',
		checking: 'Courses with questions being checked',
		archived: 'Archived courses'
	};
	let busy = $state(false);
	const toCheck = $derived(data.waiting > 0 && can(page.data.myRoles, 'courses.review'));
</script>

{#snippet primary()}
	<Button variant="secondary" icon="check" href="/admin/training?view=courses">
		Who has passed
	</Button>
	<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New course</Button>
{/snippet}

<ContentHeader {status} {primary} />

{#if form?.message && form.ok}<Notice>{form.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the courses">
	{#snippet start()}
		<ChipRow label="Which courses">
			<Chip
				label="All"
				count={counts.all}
				selected={view === 'all'}
				onclick={() => (view = 'all')}
			/>
			{#if counts.drafts || view === 'drafts'}
				<Chip
					label="Not published yet"
					count={counts.drafts}
					selected={view === 'drafts'}
					onclick={() => (view = 'drafts')}
				/>
			{/if}
			{#if counts.checking || view === 'checking'}
				<Chip
					label="Being checked"
					count={counts.checking}
					selected={view === 'checking'}
					onclick={() => (view = 'checking')}
				/>
			{/if}
			<Chip
				label="Archived"
				count={counts.archived}
				selected={view === 'archived'}
				onclick={() => (view = 'archived')}
			/>
		</ChipRow>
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
				<Button variant="secondary" icon="check" href="/admin/courses/review">
					Check {plural(data.waiting, 'question')}
				</Button>
			</span>
		{/if}
	{/snippet}
</Toolbar>
{#if toCheck}
	<!-- On a phone the search keeps the row; the same button sits under it. -->
	<div class="below-640">
		<Button variant="secondary" icon="check" href="/admin/courses/review">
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
							onselect: () => menuAction('?/unarchive', { slug: c.slug })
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
		{#if c.state === 'archived'}
			<form
				method="POST"
				action="?/unarchive"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				<Button
					type="submit"
					name="slug"
					value={c.slug}
					variant="secondary"
					size="sm"
					disabled={busy}
				>
					Bring back<span class="visually-hidden"> {c.title}</span>
				</Button>
			</form>
		{/if}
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
				data-autofocus
				name="title"
				bind:value={title}
				hint="A few words, like: Running the livestream"
				error={form?.message ?? null}
			/>
			<Field
				label="Address"
				optional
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
