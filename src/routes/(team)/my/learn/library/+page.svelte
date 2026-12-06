<script lang="ts">
	// The Library (docs/ACADEMY-PLAN.md phase 3, DESIGN.md "Library"): every course, guide, practice
	// screen and drill, and Churchfront. Browsing is shelves, one per job and one for everyone, your
	// own jobs first (`libraryShelves`): courses as cards, then practice, guides to learn from and
	// guides that fix things. Typing, or picking Guides or Practice, turns it into one sortable
	// table (`libraryView`). Kind chips lead the toolbar, the job is a dropdown beside the search,
	// and the address holds the filter (?kind=, ?job=), so the chips are plain links.
	import { page } from '$app/state';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import GuideSections from '#lib/components/academy/GuideSections.svelte';
	import LibraryShelf from '#lib/components/academy/LibraryShelf.svelte';
	import ChurchfrontGuide from '#lib/components/courses/ChurchfrontGuide.svelte';
	import ResumeCard from '#lib/components/courses/ResumeCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import {
		Card,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		FilterBar
	} from '#lib/components/ui/index.js';
	import type { Column, SortState } from '#lib/components/ui/index.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { can } from '#lib/capabilities.js';
	import {
		LIBRARY_KINDS,
		filterLibrary,
		kindWord,
		libraryHref,
		libraryQuery,
		libraryShelves,
		libraryView,
		type LibraryItem
	} from '#lib/academy-library.js';
	import { phoneWidth } from '#lib/phone-width.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const f = $derived(libraryQuery(page.url.searchParams));
	// svelte-ignore state_referenced_locally
	let q = $state(libraryQuery(page.url.searchParams).q);
	const view = $derived(libraryView({ kind: f.kind, q }));
	const shown = $derived(filterLibrary(data.items, { kind: f.kind, job: f.job, q }));
	// A job picked: that job's shelf and the one for everyone, in full.
	const shelves = $derived(
		libraryShelves(shown, f.job ? [f.job] : data.mine, data.myTeams).filter(
			(s) => !f.job || s.id === f.job || s.id === 'everyone'
		)
	);
	// The first shelf of another team gets the "Other teams" heading over it.
	const firstOther = $derived(shelves.find((s) => s.other)?.id ?? null);
	const courseMap = $derived(new Map(data.courses.map((c) => [c.slug, c])));
	const kinds = $derived(
		LIBRARY_KINDS.filter((k) => k.id === 'all' || data.items.some((i) => i.kind === k.id))
	);
	// The Academy tabs are a phone's one row of chips: the Kind chips become a group in the
	// "Filter" Sheet under 640px and stay the row's lead from there up.
	const phone = phoneWidth();
	const kindGroup = $derived({
		key: 'kind',
		label: 'Kind',
		any: 'All',
		value: f.kind === 'all' ? '' : f.kind,
		anyHref: libraryHref({ job: f.job }),
		options: kinds
			.filter((k) => k.id !== 'all')
			.map((k) => ({ value: k.id, label: k.label, href: libraryHref({ kind: k.id, job: f.job }) }))
	});
	const jobFilter = $derived(
		data.jobChips
			? [
					{
						key: 'job',
						label: 'Job',
						any: 'Any job',
						value: f.job ?? '',
						anyHref: libraryHref({ kind: f.kind }),
						options: TRAINING_JOBS.map((j) => ({
							value: j,
							label: TRAINING_INFO[j].job,
							href: libraryHref({ kind: f.kind, job: j })
						}))
					}
				]
			: []
	);

	const jobWords = (i: LibraryItem) =>
		i.jobs.length ? i.jobs.map((j) => TRAINING_INFO[j].job).join(', ') : 'Everyone';
	const columns: Column<LibraryItem>[] = [
		{ key: 'title', label: 'Title', role: 'primary', sortable: true, minWidth: '14rem' },
		{
			key: 'kind',
			label: 'Kind',
			type: 'chip',
			value: (i) => kindWord(i.kind),
			tone: () => 'neutral',
			role: 'secondary',
			sortable: true
		},
		{ key: 'jobs', label: 'Job', value: jobWords, role: 'meta', sortable: true },
		{ key: 'state', label: 'Your progress', role: 'status', sortable: true }
	];
	let sort = $state<SortState>(null);
	// The course on the go already leads one of your own shelves (its card says "In progress"):
	// then the page does not say it twice.
	const resumeOnShelf = $derived(
		view === 'shelves' &&
			!!data.resume &&
			shelves.some((s) => s.mine && s.courses.some((c) => data.resume!.href.startsWith(c.href)))
	);
</script>

<Seo title="Library" noindex />

<div class="page-wrap page-col">
	<AcademyHeader current="/my/learn/library" lede="Courses, guides, practice and Churchfront." />

	{#snippet kindRow()}
		<ChipRow label="Kind">
			{#each kinds as k (k.id)}
				<Chip
					label={k.label}
					href={libraryHref({ kind: k.id, job: f.job })}
					selected={f.kind === k.id}
				/>
			{/each}
		</ChipRow>
	{/snippet}

	<FilterBar
		label="Search and filter the library"
		bind:q
		searchLabel="Search the library"
		placeholder="Search the library"
		filters={phone.narrow ? [kindGroup, ...jobFilter] : jobFilter}
		clearHref={f.kind !== 'all' || f.job ? libraryHref({}) : undefined}
		tour="library-filters"
		lead={phone.narrow ? undefined : kindRow}
	/>

	<div class="stack">
		{#if data.resume && (f.kind === 'all' || f.kind === 'course') && !q && !resumeOnShelf}
			<ResumeCard resume={data.resume} />
		{/if}

		{#if view === 'churchfront'}
			<ChurchfrontGuide />
		{:else if !shown.length}
			<EmptyState title="Nothing matches" icon="search">
				Try fewer words, or another kind or job.
			</EmptyState>
		{:else if view === 'table'}
			<Card pad="flush" label="Library results">
				<DataTable
					{columns}
					rows={shown}
					rowKey={(i) => i.id}
					caption="{shown.length} in the library"
					href={(i) => i.href}
					bind:sort
					sticky={false}
				/>
			</Card>
		{:else}
			{#each shelves as s (s.id)}
				<LibraryShelf
					shelf={s}
					courses={courseMap}
					cap={f.job ? undefined : 5}
					otherTeams={s.id === firstOther}
				/>
			{/each}
		{/if}

		{#if view === 'shelves' && !f.job && data.sections.length}
			<GuideSections sections={data.sections} documents={can(data.myRoles, 'library.read')} />
		{/if}
	</div>
</div>
