<script lang="ts">
	// Academy editing: guides, courses, learning paths, checklists, documents, training links and the
	// questions waiting for a check, on one page. `?kind=` picks one (read here with viewParam, never
	// in the load); the "Show" menu holds only the kinds the person may open (each kind is in the
	// data only with its own capability); `all` is one searchable list of everything. Someone who may
	// open one kind goes straight to it. "New" is one button with the kinds they may make, or the
	// kind's own button on its view. The editor's menu links here with `?move=` or `?archive=`: that
	// opens the guides.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Button, Menu, ViewMenu } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import AllView from '#lib/components/academy-edit/AllView.svelte';
	import ChecklistsView from '#lib/components/academy-edit/ChecklistsView.svelte';
	import CoursesView from '#lib/components/academy-edit/CoursesView.svelte';
	import CourseStartSheet from '#lib/components/academy-edit/CourseStartSheet.svelte';
	import DocumentsView from '#lib/components/academy-edit/DocumentsView.svelte';
	import GuidesView from '#lib/components/academy-edit/GuidesView.svelte';
	import LinksView from '#lib/components/academy-edit/LinksView.svelte';
	import PathsView from '#lib/components/academy-edit/PathsView.svelte';
	import QuestionsView from '#lib/components/academy-edit/QuestionsView.svelte';
	import {
		allStatus,
		checklistsStatus,
		coursesStatus,
		documentsStatus,
		guidesStatus,
		linksStatus,
		pathsStatus
	} from '#lib/components/academy-edit/words.js';
	import { ACADEMY_KINDS, ACADEMY_KIND_WORDS, type AcademyKind } from '#lib/academy-editing.js';
	import { viewParam } from '#lib/view-param.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const kinds = $derived(ACADEMY_KINDS.filter((k) => data.parts[k]));
	const single = $derived(kinds.length === 1);
	// The guide editor's "Move" and "Archive" links carry `move=` or `archive=`: they open the guides.
	const toGuides = $derived(
		data.parts.guides && (page.url.searchParams.has('move') || page.url.searchParams.has('archive'))
	);
	const kind = $derived<AcademyKind | 'all'>(
		single
			? kinds[0]
			: toGuides
				? 'guides'
				: viewParam<AcademyKind | 'all'>(page.url, 'kind', ['all', ...kinds], 'all')
	);
	const hrefOf = (k: AcademyKind | 'all') =>
		k === 'all' ? '/admin/wiki' : `/admin/wiki?kind=${k}`;
	const waiting = $derived(data.questions?.total ?? 0);

	// "Start a course" is a sheet; a refusal (it carries the typed address back) reopens it.
	let startOpen = $state(false);
	const startError = $derived(
		result && !result.ok && form && 'slug' in form ? result.message : null
	);
	$effect(() => {
		if (startError) startOpen = true;
	});

	const makes = $derived({
		guide: data.parts.guides,
		course: data.parts.courses,
		document: data.parts.documents
	});
	const makeCount = $derived(Object.values(makes).filter(Boolean).length);

	const status = $derived.by(() => {
		switch (kind) {
			case 'guides':
				return data.rows ? guidesStatus(data.rows) : '';
			case 'courses':
				return data.courses ? coursesStatus(data.courses) : '';
			case 'paths':
				return data.paths ? pathsStatus(data.paths) : '';
			case 'checklists':
				return data.slots ? checklistsStatus(data.slots) : '';
			case 'documents':
				return data.documents ? documentsStatus(data.documents) : '';
			case 'links':
				return data.lists ? linksStatus(data.lists) : '';
			case 'questions':
				return waiting
					? `${waiting} ${waiting === 1 ? 'question' : 'questions'} waiting for a check.`
					: '';
			default:
				return allStatus({
					guides: data.rows?.length,
					courses: data.courses?.items.length,
					paths: data.paths?.length,
					checklists: data.slots?.length,
					documents: data.documents?.docs.length,
					links: data.lists?.length,
					questions: waiting
				});
		}
	});
</script>

{#snippet lead()}
	{#if !single}
		<ViewMenu
			options={[
				{ value: 'all', label: ACADEMY_KIND_WORDS.all },
				...kinds.map((k) => ({ value: k, label: ACADEMY_KIND_WORDS[k] }))
			]}
			value={kind}
			onpick={(v) => goto(hrefOf(v as AcademyKind | 'all'), { reset: false })}
		/>
	{/if}
{/snippet}

{#snippet primary()}
	{#if kind === 'guides' && makes.guide}
		<Button href="/admin/wiki/new" icon="plus">New guide</Button>
	{:else if kind === 'courses' && makes.course}
		{#if can(page.data.myRoles, 'rota.read')}<Button
				variant="secondary"
				icon="check"
				href="/my/learn/team?view=passed"
			>
				Who has passed
			</Button>{/if}
		<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New course</Button>
	{:else if kind === 'documents' && makes.document}
		<Button href="/wiki/library" variant="secondary">See it as the team does</Button>
		<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
	{:else if kind === 'all' && makeCount === 1}
		{#if makes.guide}
			<Button href="/admin/wiki/new" icon="plus">New guide</Button>
		{:else if makes.course}
			<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New course</Button>
		{:else}
			<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
		{/if}
	{:else if kind === 'all' && makeCount > 1}
		<Menu
			label="New"
			align="end"
			items={[
				...(makes.guide ? [{ label: 'New guide', href: '/admin/wiki/new' }] : []),
				...(makes.course ? [{ label: 'New course', onselect: () => (startOpen = true) }] : []),
				...(makes.document
					? [{ label: 'Add to the library', href: '/admin/wiki/library/add' }]
					: [])
			]}
		/>
	{/if}
{/snippet}

<ContentHeader title="Academy editing" {status} {primary} />

{#key kind}
	{#if kind === 'guides' && data.rows}
		<GuidesView
			data={{ rows: data.rows, archived: data.archived!, limited: data.limited! }}
			{result}
			{lead}
		/>
	{:else if kind === 'courses' && data.courses}
		<CoursesView data={data.courses} {result} canCheck={data.parts.questions} {lead} />
	{:else if kind === 'paths' && data.paths}
		<PathsView data={{ paths: data.paths }} {lead} />
	{:else if kind === 'checklists' && data.slots}
		<ChecklistsView data={{ slots: data.slots }} {lead} />
	{:else if kind === 'documents' && data.documents}
		<DocumentsView data={data.documents} message={result?.message ?? null} {lead} />
	{:else if kind === 'links' && data.lists}
		<LinksView data={{ lists: data.lists }} {lead} />
	{:else if kind === 'questions' && data.questions}
		<QuestionsView detail={data.questions.detail} form={result} {lead} />
	{:else}
		<AllView {data} {lead} />
	{/if}
{/key}

<CourseStartSheet bind:open={startOpen} error={startError} />
