<script lang="ts">
	// The Library (docs/ACADEMY-PLAN.md phase 3, DESIGN.md "Library"): every course, guide, practice
	// screen and drill, and Churchfront, in ONE list. Kind chips lead the one-row toolbar, the job
	// is a dropdown beside the search, and the address holds the filter (?kind=, ?job=), so the
	// chips are plain links. Typing filters as you go. Guides keep their /wiki addresses.
	import { page } from '$app/state';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import ChurchfrontGuide from '#lib/components/courses/ChurchfrontGuide.svelte';
	import ResumeCard from '#lib/components/courses/ResumeCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import {
		Card,
		Chip,
		ChipRow,
		EmptyState,
		FilterBar,
		ListRow,
		SectionHeader
	} from '#lib/components/ui/index.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { can } from '#lib/capabilities.js';
	import {
		KIND_SEM,
		LIBRARY_KINDS,
		filterLibrary,
		itemMeta,
		libraryHref,
		libraryQuery
	} from '#lib/academy-library.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const f = $derived(libraryQuery(page.url.searchParams));
	// svelte-ignore state_referenced_locally
	let q = $state(libraryQuery(page.url.searchParams).q);
	const shown = $derived(filterLibrary(data.items, { kind: f.kind, job: f.job, q }));
	// With "All", one group per kind, so seventy rows still scan.
	const groups = $derived(
		LIBRARY_KINDS.filter((k) => k.id !== 'all')
			.map((k) => ({ ...k, items: shown.filter((i) => i.kind === k.id) }))
			.filter((g) => g.items.length)
	);
	const kinds = $derived(
		LIBRARY_KINDS.filter((k) => k.id === 'all' || data.items.some((i) => i.kind === k.id))
	);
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
</script>

<Seo title="Library" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/library"
		lede="Courses, guides, practice and videos in one place. Pick a kind or a job, or type what you need."
	/>

	<FilterBar
		label="Search and filter the library"
		bind:q
		searchLabel="Search the library"
		placeholder="Search the library"
		filters={jobFilter}
		clearHref={f.kind !== 'all' || f.job ? libraryHref({}) : undefined}
		tour="library-filters"
	>
		{#snippet lead()}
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
	</FilterBar>

	<div class="dash">
		<div class="s-8 m-12 stack">
			{#if data.resume && (f.kind === 'all' || f.kind === 'course') && !q}
				<ResumeCard resume={data.resume} />
			{/if}
			{#if f.kind === 'churchfront'}
				<ChurchfrontGuide />
			{:else if !groups.length}
				<EmptyState title="Nothing matches" icon="search">
					Try fewer words, or another kind or job.
				</EmptyState>
			{:else}
				{#each groups as g (g.id)}
					<section class="stack" aria-labelledby="lib-{g.id}">
						{#if f.kind === 'all'}
							<SectionHeader id="lib-{g.id}" level={2} title={g.label} count={g.items.length} />
						{:else}
							<h2 id="lib-{g.id}" class="visually-hidden">{g.label}</h2>
						{/if}
						<Card pad="flush" label={g.label}>
							<ul class="ui-list" data-vt-cards>
								{#each g.items as i (i.id)}
									<ListRow
										title={i.title}
										meta={itemMeta(i)}
										href={i.href}
										sem={KIND_SEM[i.kind]}
									/>
								{/each}
							</ul>
						</Card>
					</section>
				{/each}
			{/if}
		</div>

		<div class="s-4 m-12 stack">
			<Card
				title="Browse guides by section"
				pad="flush"
				link={{ href: '/wiki', label: 'Guides home' }}
			>
				<ul class="ui-list" data-vt-cards>
					{#each data.sections as s (s.slug)}
						<ListRow title={s.title} href="/wiki/{s.slug}" />
					{/each}
					{#if can(data.myRoles, 'library.read')}
						<ListRow
							title="Documents"
							meta="Manuals and files the team keeps"
							href="/wiki/library"
						/>
					{/if}
					<ListRow
						title="Glossary"
						meta="Words we use, and what they mean"
						href="/my/learn/terms"
					/>
				</ul>
			</Card>
		</div>
	</div>
</div>
