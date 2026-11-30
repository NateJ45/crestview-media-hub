<script lang="ts">
	// The Library: search inside every document, filter by kind, room, job and status, and a
	// grid that fills the width. DESIGN.md "Document library".
	import { page } from '$app/state';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DocCard from './DocCard.svelte';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import { Button, Card, EmptyState, FilterBar } from '#lib/components/ui/index.js';
	import { GEAR_JOB_WORDS } from '#lib/gear.js';
	import {
		LIBRARY_JOBS,
		LIBRARY_KINDS,
		LIBRARY_KIND_WORDS,
		LIBRARY_ROOMS,
		LIBRARY_STATUSES,
		LIBRARY_STATUS_WORDS,
		matchesFilters,
		type LibraryCard,
		type LibraryFilters,
		type LibraryHit
	} from '#lib/library.js';
	import { prefersReducedMotion } from '#lib/motion.js';

	let {
		data
	}: {
		data: {
			q: string;
			docs: LibraryCard[];
			hits: LibraryHit[] | null;
			canManage: boolean;
			gearNames: Record<string, string>;
		};
	} = $props();

	const filters = $derived<LibraryFilters>({
		kind: page.url.searchParams.get('kind') ?? '',
		room: page.url.searchParams.get('room') ?? '',
		job: page.url.searchParams.get('job') ?? '',
		status: page.url.searchParams.get('status') ?? ''
	});
	const on = $derived(Object.values(filters).filter(Boolean).length);

	const all = $derived<(LibraryHit | { item: LibraryCard })[]>(
		data.hits ?? data.docs.map((item) => ({ item }))
	);
	const shown = $derived(all.filter((e) => matchesFilters(e.item, filters)));

	// Only offer a filter that would find something.
	const kinds = $derived(LIBRARY_KINDS.filter((k) => data.docs.some((d) => d.kind === k)));
	const jobs = $derived(LIBRARY_JOBS.filter((j) => data.docs.some((d) => d.jobs.includes(j))));
	const statuses = $derived(LIBRARY_STATUSES.filter((s) => data.docs.some((d) => d.status === s)));

	/** The address with one filter set to a value (or cleared with ''); the search is kept. */
	function href(key: keyof LibraryFilters, value: string) {
		const p = new URLSearchParams(page.url.searchParams.toString());
		if (value) p.set(key, value);
		else p.delete(key);
		const s = p.toString();
		return s ? `/wiki/library?${s}` : '/wiki/library';
	}

	const groups = $derived([
		{
			key: 'kind',
			label: 'Kind',
			any: 'Any kind',
			value: filters.kind,
			anyHref: href('kind', ''),
			options: kinds.map((k) => ({ value: k, label: LIBRARY_KIND_WORDS[k], href: href('kind', k) }))
		},
		{
			key: 'room',
			label: 'Room',
			any: 'Any room',
			value: filters.room,
			anyHref: href('room', ''),
			options: LIBRARY_ROOMS.map((r) => ({ value: r, label: r, href: href('room', r) }))
		},
		{
			key: 'job',
			label: 'Job',
			any: 'Any job',
			value: filters.job,
			anyHref: href('job', ''),
			options: jobs.map((j) => ({ value: j, label: GEAR_JOB_WORDS[j], href: href('job', j) }))
		},
		{
			key: 'status',
			label: 'Status',
			any: 'Any status',
			value: filters.status,
			anyHref: href('status', ''),
			options: statuses.map((st) => ({
				value: st,
				label: LIBRARY_STATUS_WORDS[st],
				href: href('status', st)
			}))
		}
	]);

	const linked = (ids: string[]) => ids.flatMap((id) => data.gearNames[id] ?? []);
	const count = $derived(
		`${shown.length} ${shown.length === 1 ? 'document' : 'documents'}${data.q ? ` matching "${data.q}"` : ''}`
	);
	const ms = $derived(prefersReducedMotion() ? 0 : 200);

	let q = $state('');
	$effect(() => {
		q = data.q;
	});
</script>

{#snippet actions()}
	{#if data.canManage}
		<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
	{/if}
	<Button href="/wiki/library/record" variant="secondary">Record of changes</Button>
{/snippet}

<AcademyHeader
	current="/wiki"
	title="Documents"
	lede="Manuals, wiring, procedures and the paperwork behind them, all in one place."
	status={count}
	{actions}
/>

<FilterBar
	label="Search and filter the documents"
	tour="library-tools"
	searchLabel="Search inside documents"
	placeholder="Search inside documents"
	action="/wiki/library"
	hidden={{ ...filters }}
	bind:q
	filters={groups}
	clearHref={data.q || on ? '/wiki/library' : undefined}
>
	{#snippet lead()}<LibrarySwitch current="documents" inline />{/snippet}
</FilterBar>

{#if shown.length}
	<ul class="grid" data-tour="library-list">
		{#each shown as e (e.item.id)}
			<li animate:flip={{ duration: ms }} in:fade={{ duration: ms }}>
				<DocCard
					doc={e.item}
					linked={linked(e.item.gear)}
					snippet={'snippet' in e ? e.snippet : undefined}
					page={'page' in e ? e.page : null}
				/>
			</li>
		{/each}
	</ul>
{:else}
	<Card pad="lg" label="Nothing found">
		<EmptyState title={data.docs.length ? 'Nothing matches' : 'No documents yet'} icon="search">
			{data.docs.length
				? 'Try fewer words, or take a filter off.'
				: 'When a coordinator adds a document or a manual, it shows here.'}
			{#snippet action()}
				{#if data.docs.length}
					<Button variant="secondary" href="/wiki/library">Show everything</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.grid li {
		min-width: 0;
	}
</style>
