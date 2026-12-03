<script lang="ts">
	// The Library: search inside every document, filter by kind, room, job and status. With no
	// search or filter the documents are grouped by kind (the first group open, the rest folded
	// to a count), so the first useful item is on the first screen; a search groups its hits by
	// kind. An empty box offers recent and suggested searches. DESIGN.md "Document library".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DocCard from './DocCard.svelte';
	import DocRows from './DocRows.svelte';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import { Button, Card, Chip, ChipRow, EmptyState, FilterBar } from '#lib/components/ui/index.js';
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

	// Grouped by kind, in the usual order of kinds; only kinds that have a document.
	const grouped = $derived(
		LIBRARY_KINDS.map((k) => ({
			kind: k,
			label: LIBRARY_KIND_WORDS[k],
			entries: shown.filter((e) => e.item.kind === k)
		})).filter((g) => g.entries.length > 0)
	);
	const searching = $derived(!!data.q || on > 0);

	// What people usually look for, and what this person looked for last (kept in this browser).
	const SUGGESTED = ['wireless mic', 'sound desk', 'projector', 'camera', 'wiring', 'stream'];
	let recent = $state<string[]>([]);
	// On a phone every kind starts folded (13 manuals alone are 780px); the first opens on wider screens.
	let phone = $state(false);
	onMount(() => {
		phone = matchMedia('(max-width: 47.99rem)').matches;
		try {
			const kept: string[] = JSON.parse(localStorage.getItem('library-recent') ?? '[]');
			const now = data.q ? [data.q, ...kept.filter((x) => x !== data.q)].slice(0, 5) : kept;
			if (data.q) localStorage.setItem('library-recent', JSON.stringify(now));
			recent = now.filter((x) => x !== data.q);
		} catch {
			recent = [];
		}
	});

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
	current="/my/learn/library"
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

{#if !searching}
	<ChipRow label="Search suggestions" tour="library-suggest">
		{#each recent as r (r)}
			<Chip label={r} icon="clock" href="/wiki/library?q={encodeURIComponent(r)}" />
		{/each}
		{#each SUGGESTED as t (t)}
			<Chip label={t} icon="search" href="/wiki/library?q={encodeURIComponent(t)}" />
		{/each}
	</ChipRow>
{/if}

{#if shown.length && !searching}
	<div class="folds" data-tour="library-list">
		{#each grouped as g, i (g.kind)}
			<details class="fold" open={i === 0 && !phone}>
				<summary>
					<span class="gt">{g.label}</span>
					<span class="gn">{g.entries.length}</span>
				</summary>
				<DocRows docs={g.entries.map((e) => e.item)} />
			</details>
		{/each}
	</div>
{:else if shown.length}
	<div class="folds" data-tour="library-list">
		{#each grouped as g (g.kind)}
			<section class="hits" aria-label={g.label}>
				<h2>{g.label} <span class="gn">{g.entries.length}</span></h2>
				<ul class="grid">
					{#each g.entries as e (e.item.id)}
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
			</section>
		{/each}
	</div>
{:else}
	<Card pad="lg" label="Nothing found">
		<EmptyState title={data.docs.length ? 'Nothing matches' : 'No documents yet'} icon="search">
			{data.docs.length
				? 'Try fewer words, or take a filter off.'
				: 'When a leader adds a document or a manual, it shows here.'}
			{#snippet action()}
				{#if data.docs.length}
					<Button variant="secondary" href="/wiki/library">Show everything</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{/if}

<style>
	.folds {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.fold {
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		overflow: hidden;
	}
	.fold > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 52px;
		padding: 0 var(--s-4);
		font-weight: var(--w-bold);
		cursor: pointer;
		list-style-position: inside;
	}
	.fold[open] > summary {
		border-bottom: 1px solid var(--ln);
	}
	.fold > summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.gn {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.hits {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.hits h2 {
		margin: 0;
		font-size: var(--t-md);
	}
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
