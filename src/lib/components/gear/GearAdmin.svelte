<script lang="ts">
	// The leaders' equipment list (docs/DESIGN.md "Gear list"): the same inventory table the team
	// reads, with the leaders' controls. A row opens the edit form; its trailing actions open the
	// item's card and archive it. In use and Archived are two views of one table; archived items
	// can come back and nothing is deleted. The pages beside this one (stickers, maps, plans) are
	// one quiet row over the table, so the header holds the one action, Add gear.
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		FilterBar,
		IconButton
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/data-table.js';
	import { gearHref, jobWords, type GearItemPrivate, type GearState as State } from '#lib/gear.js';
	import GearForm from './GearForm.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import type { GearPhoto } from '#lib/server/gear.js';

	let {
		items,
		archived,
		faults,
		guides,
		photos = {},
		library = [],
		message = null
	}: {
		items: GearItemPrivate[];
		archived: GearItemPrivate[];
		faults: Record<string, number>;
		photos?: Record<string, GearPhoto>;
		library?: { id: string; name: string; alt: string }[];
		guides: { slug: string; title: string }[];
		message?: string | null;
	} = $props();

	type View = 'live' | 'attention' | 'archived';
	let view = $state<View>('live');
	let query = $state('');
	let open = $state(false);
	let editing = $state<GearItemPrivate | null>(null);
	let saved = $state('');

	const wrong = (i: GearItemPrivate) => i.state !== 'working' || !!faults[i.id];
	const live = $derived(view !== 'archived');
	const pool = $derived(
		view === 'archived' ? archived : view === 'attention' ? items.filter(wrong) : items
	);
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const rows = q
			? pool.filter((i) => `${i.name} ${i.room} ${jobWords(i.job)}`.toLowerCase().includes(q))
			: [...pool];
		return rows.sort((a, b) => a.name.localeCompare(b.name));
	});
	const needing = $derived(items.filter(wrong).length);
	const status = $derived(
		`${items.length} ${items.length === 1 ? 'item' : 'items'}, ${needing} needing attention`
	);

	const SEVERITY: Record<State, number> = { out: 0, watch: 1, working: 2 };
	const columns: Column<GearItemPrivate>[] = [
		{
			key: 'name',
			label: 'Name',
			type: 'custom',
			role: 'primary',
			sortable: true,
			minWidth: '14rem',
			value: (i) => i.name
		},
		{
			key: 'room',
			label: 'Room',
			sortable: true,
			role: 'hide',
			minWidth: '10.5rem',
			wideOnly: true
		},
		{
			key: 'job',
			label: 'Job',
			type: 'chip',
			sortable: true,
			role: 'hide',
			wideOnly: true,
			value: (i) => jobWords(i.job),
			tone: (i) => i.job || 'neutral'
		},
		{
			key: 'state',
			label: 'State',
			type: 'custom',
			role: 'hide',
			sortable: true,
			value: (i) => SEVERITY[i.state]
		},
		{
			key: 'faults',
			label: 'Open faults',
			type: 'custom',
			role: 'hide',
			minWidth: '7.5rem',
			value: (i) => faults[i.id] || 0
		}
	];

	function edit(item: GearItemPrivate | null) {
		editing = item;
		saved = '';
		open = true;
	}
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => edit(null)}>Add gear</Button>
	{/snippet}
</ContentHeader>

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

<nav class="beside" aria-label="More for gear">
	<Button href="/admin/gear/stickers" variant="quiet" size="sm" icon="print">Print stickers</Button>
	<Button href="/admin/gear/map" variant="quiet" size="sm" icon="layers">Booth maps</Button>
	<Button href="/admin/gear/plans" variant="quiet" size="sm" icon="edit">Plans</Button>
</nav>

<div class="table" data-tour="gear-admin-list">
	<DataTable
		{columns}
		rows={shown}
		rowKey={(i) => i.id}
		caption={live ? 'Gear in use' : 'Archived gear'}
		onrowclick={live ? (i) => edit(i) : undefined}
		rowmenu={(i) =>
			live && [
				[
					{ label: 'Edit', icon: 'edit', onselect: () => edit(i) },
					{ label: 'Open the card', icon: 'external', href: gearHref(i.id) }
				]
			]}
	>
		{#snippet toolbar()}
			<FilterBar
				label="Search and filter the gear"
				searchLabel="Search gear"
				placeholder="Name, room or job"
				bind:q={query}
				count={query.trim() ? `${shown.length} of ${pool.length}` : undefined}
			>
				{#snippet lead()}
					<ChipRow label="Which gear to show">
						<Chip
							label="In use"
							count={items.length}
							selected={view === 'live'}
							onclick={() => (view = 'live')}
						/>
						<Chip
							label="Needs attention"
							icon="alert"
							count={needing}
							selected={view === 'attention'}
							onclick={() => (view = view === 'attention' ? 'live' : 'attention')}
						/>
						<Chip
							label="Archived"
							count={archived.length}
							selected={view === 'archived'}
							onclick={() => (view = view === 'archived' ? 'live' : 'archived')}
						/>
					</ChipRow>
				{/snippet}
			</FilterBar>
		{/snippet}
		{#snippet cell(item, col)}
			{#if col.key === 'name'}
				<span class="item">
					<GearTile kind={item.kind} job={item.job} size={36} photo={photos[item.photo] ?? null} />
					<span class="words">
						<span class="name">{item.name}</span>
						<span class="sub">
							{[item.room || 'No room set', jobWords(item.job)].join(' · ')}
						</span>
						<span class="line">
							<GearState state={item.state} />
							<span class="facts">
								<span>{item.room || 'No room set'}</span>
								{#if faults[item.id]}
									<span>{faults[item.id]} open {faults[item.id] === 1 ? 'fault' : 'faults'}</span>
								{/if}
							</span>
						</span>
					</span>
				</span>
			{:else if col.key === 'state'}
				<GearState state={item.state} />
			{:else if col.key === 'faults'}
				{#if faults[item.id]}
					<a class="open" href="/admin/faults?item={item.id}">
						{faults[item.id]} open
					</a>
				{:else}
					<span class="none" aria-label="None">–</span>
				{/if}
			{/if}
		{/snippet}
		{#snippet rowActions(item)}
			{#if live}
				<!-- A phone row keeps one action beside the name; the card is a tap away in the form. -->
				<span class="wide-act">
					<IconButton
						icon="external"
						label="Open the card for {item.name}"
						href={gearHref(item.id)}
					/>
				</span>
				<form method="post" action="?/archive" use:enhance>
					<input type="hidden" name="id" value={item.id} />
					<IconButton type="submit" icon="archive" label="Archive {item.name}" />
				</form>
			{:else}
				<form method="post" action="?/unarchive" use:enhance>
					<input type="hidden" name="id" value={item.id} />
					<Button type="submit" size="sm" variant="secondary" aria-label="Bring back {item.name}">
						Bring back
					</Button>
				</form>
			{/if}
		{/snippet}
		{#snippet empty()}
			{#if query.trim()}
				<EmptyState kind="filtered" onclear={() => (query = '')}>
					Try another name, room or job.
				</EmptyState>
			{:else if view === 'attention'}
				<EmptyState kind="done" title="Everything is working">
					Nothing is out of action, on watch or waiting on a fault.
				</EmptyState>
			{:else if view === 'archived'}
				<EmptyState kind="nobody" title="Nothing is archived" icon="archive">
					An item you archive waits here and can come back. Nothing is deleted.
				</EmptyState>
			{:else}
				<EmptyState kind="first" title="No gear yet" icon="layers">
					Add the first item, then print its sticker so the team can scan it in the booth.
					{#snippet action()}
						<Button type="button" icon="plus" onclick={() => edit(null)}>Add gear</Button>
					{/snippet}
				</EmptyState>
			{/if}
		{/snippet}
	</DataTable>
</div>

<GearForm bind:open item={editing} {guides} {library} onsaved={(m) => (saved = m)} />

<style>
	.beside {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.table {
		min-width: 0;
	}
	.item {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		min-width: 0;
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.sub {
		display: none;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	@media (min-width: 720px) and (max-width: 1279.98px) {
		.sub {
			display: block;
		}
	}
	.line {
		display: none;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	.facts {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
	}
	.facts span + span::before {
		content: '·';
		content: '·' / '';
		margin-right: var(--s-2);
		color: var(--ink3);
	}
	@media (max-width: 719.98px) {
		.wide-act {
			display: none;
		}
		.item {
			padding: var(--s-1) 0;
		}
		.line {
			display: flex;
		}
	}
	.open {
		font-weight: var(--w-semi);
		color: var(--warn);
	}
	.none {
		color: var(--ink3);
	}
</style>
