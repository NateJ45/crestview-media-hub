<script lang="ts">
	// The Library: search inside every document, filter by kind, room, job and status, and a
	// grid that fills the width. DESIGN.md "Document library".
	import { page } from '$app/state';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DocCard from './DocCard.svelte';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import {
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		Toolbar
	} from '#lib/components/ui/index.js';
	import { sem } from '#lib/semantics.js';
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

	/** The address with one filter switched on, or off when it already is. */
	function toggle(key: keyof LibraryFilters, value: string) {
		const p = new URLSearchParams(page.url.searchParams.toString());
		if (p.get(key) === value) p.delete(key);
		else p.set(key, value);
		const s = p.toString();
		return s ? `/wiki/library?${s}` : '/wiki/library';
	}

	const linked = (ids: string[]) => ids.flatMap((id) => data.gearNames[id] ?? []);
	const count = $derived(`${shown.length} ${shown.length === 1 ? 'document' : 'documents'}`);
	const ms = $derived(prefersReducedMotion() ? 0 : 200);

	let open = $state(false);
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
	lede="Manuals, wiring, procedures and the paperwork behind them, all in one place."
	{actions}
/>
<LibrarySwitch current="documents" />

<form
	class="search"
	method="GET"
	action="/wiki/library"
	role="search"
	data-sveltekit-keepfocus
	data-tour="library-tools"
>
	{#each Object.entries(filters) as [k, v] (k)}
		{#if v}<input type="hidden" name={k} value={v} />{/if}
	{/each}
	<Toolbar label="Search and filter the documents">
		{#snippet search()}
			<div class="box">
				<div class="field">
					<Field
						id="lib-q"
						label="Search inside documents"
						type="search"
						name="q"
						icon="search"
						bind:value={q}
						placeholder="Model or cable"
						maxlength={100}
					/>
				</div>
				<Button type="submit" variant="secondary">Search</Button>
			</div>
		{/snippet}
	</Toolbar>
</form>

<!-- On a phone the chip rows fold behind one worded button, so the documents start sooner. -->
<div class="fold">
	<Button
		type="button"
		variant="secondary"
		icon="list"
		full
		aria-expanded={open}
		aria-controls="lib-filters"
		onclick={() => (open = !open)}
	>
		Filter{on ? ` (${on} on)` : ''}
	</Button>
</div>
<div class="filters" class:open id="lib-filters">
	<div class="wide">
		<ChipRow label="Kind">
			{#each kinds as k (k)}
				<Chip
					label={LIBRARY_KIND_WORDS[k]}
					icon={sem('lib-' + k).icon as never}
					href={toggle('kind', k)}
					selected={filters.kind === k}
				/>
			{/each}
		</ChipRow>
	</div>
	<ChipRow label="Room">
		{#each LIBRARY_ROOMS as r (r)}
			<Chip label={r} icon="home" href={toggle('room', r)} selected={filters.room === r} />
		{/each}
	</ChipRow>
	<ChipRow label="Job">
		{#each jobs as j (j)}
			<Chip
				label={GEAR_JOB_WORDS[j]}
				icon={sem('job-' + j).icon as never}
				tone={j}
				href={toggle('job', j)}
				selected={filters.job === j}
			/>
		{/each}
	</ChipRow>
	<ChipRow label="Status">
		{#each statuses as st (st)}
			<Chip
				label={LIBRARY_STATUS_WORDS[st]}
				href={toggle('status', st)}
				selected={filters.status === st}
			/>
		{/each}
	</ChipRow>
</div>

<p class="count" role="status">
	{count}{data.q ? ` matching "${data.q}"` : ''}
	{#if data.q || on}
		<a href="/wiki/library">Clear search and filters</a>
	{/if}
</p>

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
	.search {
		margin-bottom: var(--s-3);
	}
	.box {
		display: flex;
		align-items: flex-end;
		gap: var(--s-2);
		min-width: 0;
	}
	.field {
		flex: 1;
		min-width: 0;
	}
	/* Kind takes its own line; room, job and status share the next from 900px. Each is one
	   scrolling row, never a second one. */
	.fold {
		display: none;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-6);
		min-width: 0;
	}
	.filters > :global(*) {
		max-width: 100%;
		min-width: 0;
	}
	.wide {
		flex: 1 1 100%;
	}
	@media (max-width: 639px) {
		.fold {
			display: block;
		}
		.filters {
			display: none;
			flex-direction: column;
			margin-top: var(--s-3);
		}
		.filters.open {
			display: flex;
		}
	}
	.count {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin: var(--s-3) 0;
		font-size: var(--t-sm);
		color: var(--ink2);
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
