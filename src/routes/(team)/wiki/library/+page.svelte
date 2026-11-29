<script lang="ts">
	// The Library: search inside every document, filter by kind, room, job and status, and a
	// grid that fills the width. DESIGN.md "Document library".
	import { page } from '$app/state';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DocCard from '#lib/components/library/DocCard.svelte';
	import FilterChip from '#lib/components/library/FilterChip.svelte';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { Button, Card, EmptyState, Field, Toolbar } from '#lib/components/ui/index.js';
	import { GEAR_JOB_WORDS } from '#lib/gear.js';
	import {
		LIBRARY_JOBS,
		LIBRARY_KINDS,
		LIBRARY_KIND_WORDS,
		LIBRARY_ROOMS,
		LIBRARY_STATUSES,
		LIBRARY_STATUS_WORDS,
		matchesFilters,
		type LibraryFilters
	} from '#lib/library.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const filters = $derived<LibraryFilters>({
		kind: page.url.searchParams.get('kind') ?? '',
		room: page.url.searchParams.get('room') ?? '',
		job: page.url.searchParams.get('job') ?? '',
		status: page.url.searchParams.get('status') ?? ''
	});
	const filtering = $derived(Object.values(filters).some(Boolean));

	type Entry = Exclude<typeof data.hits, null>[number];
	const all = $derived<(Entry | { item: (typeof data.docs)[number] })[]>(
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

<svelte:head><title>Documents and manuals · Crestview Media Team</title></svelte:head>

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

<form class="search" method="GET" action="/wiki/library" role="search" data-sveltekit-keepfocus>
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
						placeholder="A model, a cable, a setting"
						maxlength={100}
					/>
				</div>
				<Button type="submit" variant="secondary">Search</Button>
			</div>
		{/snippet}
	</Toolbar>
</form>

<!-- On a phone the chips fold behind one worded button, so the documents start sooner. -->
<button
	type="button"
	class="fbtn"
	aria-expanded={open}
	aria-controls="lib-filters"
	onclick={() => (open = !open)}
>
	<Icon name="list" size={18} stroke={2.2} />
	Filter{filtering ? ` (${Object.values(filters).filter(Boolean).length} on)` : ''}
</button>
<div class="filters" class:open id="lib-filters">
	<div class="group" role="group" aria-label="Kind">
		<span class="gl" aria-hidden="true">Kind</span>
		{#each kinds as k (k)}
			<FilterChip
				label={LIBRARY_KIND_WORDS[k]}
				href={toggle('kind', k)}
				selected={filters.kind === k}
			/>
		{/each}
	</div>
	<div class="group" role="group" aria-label="Room">
		<span class="gl" aria-hidden="true">Room</span>
		{#each LIBRARY_ROOMS as r (r)}
			<FilterChip label={r} href={toggle('room', r)} selected={filters.room === r} />
		{/each}
	</div>
	<div class="group" role="group" aria-label="Job">
		<span class="gl" aria-hidden="true">Job</span>
		{#each jobs as j (j)}
			<FilterChip label={GEAR_JOB_WORDS[j]} href={toggle('job', j)} selected={filters.job === j} />
		{/each}
	</div>
	<div class="group" role="group" aria-label="Status">
		<span class="gl" aria-hidden="true">Status</span>
		{#each statuses as s (s)}
			<FilterChip
				label={LIBRARY_STATUS_WORDS[s]}
				href={toggle('status', s)}
				selected={filters.status === s}
			/>
		{/each}
	</div>
</div>

<p class="count" role="status">
	{count}{data.q ? ` matching "${data.q}"` : ''}
	{#if data.q || filtering}
		<a href="/wiki/library">Clear search and filters</a>
	{/if}
</p>

{#if shown.length}
	<ul class="grid">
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
	/* Groups sit side by side and share lines, to keep the list near the top. */
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-6);
	}
	.group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.gl {
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--ink2);
		min-width: 3rem;
	}
	.fbtn {
		display: none;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--acc);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.fbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (max-width: 639px) {
		.fbtn {
			display: inline-flex;
		}
		.filters {
			display: none;
			margin-top: var(--s-3);
		}
		.filters.open {
			display: flex;
		}
		/* One line per group, scrolling sideways, never a tall stack of chips. */
		.group {
			flex-wrap: nowrap;
			max-width: 100%;
			overflow-x: auto;
			padding: 3px;
			margin: -3px;
			scrollbar-width: none;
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
