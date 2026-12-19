<script lang="ts">
	// The equipment list (docs/DESIGN.md "Gear list"): ONE inventory. From 720px a dense table
	// (name, room, job, state, next upkeep, open faults) with its toolbar in the same card: three
	// chips that narrow it (All, Needs attention, Due soon), a search box and the Job and Room
	// dropdowns. On a phone each row is the kit's list row: the item's tile and name, its state
	// lamp, one muted line and a chevron. The state lamp is `GearState` (never red or green);
	// upkeep words are neutral, amber only once a job is overdue.
	//
	// A gear leader (`leader`, only present with gear.manage) gets the old /admin/gear table's controls
	// on this same list: Edit and Archive on each row and in its menu, the Archived view with Bring
	// back, and the add/edit sheet (the page header calls `add()`). Nothing is deleted.
	import { enhance } from '$app/forms';
	import { menuAction } from '#lib/forms/enhance.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		DataTable,
		EmptyState,
		FilterBar,
		IconButton,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/data-table.js';
	import { upkeepState, upkeepWords } from '#lib/gear-upkeep.js';
	import {
		gearHref,
		GEAR_JOBS,
		GEAR_JOB_WORDS,
		jobWords,
		type GearItem,
		type GearItemPrivate,
		type GearState as State
	} from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import type { gearLeaderData } from '#lib/server/gear-route.js';
	import GearForm from './GearForm.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';

	export type GearDue = { nextDue: string; what: string; jobs: number };
	/** What only a gear leader is sent (absent otherwise). */
	export type GearLeader = NonNullable<Awaited<ReturnType<typeof gearLeaderData>>>;

	let {
		items,
		faults = {},
		photos = {},
		due = {},
		today,
		leader = undefined,
		message = null,
		canFaults = false
	}: {
		items: GearItem[];
		faults?: Record<string, number>;
		/** Library photos by the `media:<id>` an item holds. */
		photos?: Record<string, GearPhoto>;
		/** The soonest upkeep job on each item, by item id. */
		due?: Record<string, GearDue>;
		/** The church's today (yyyy-MM-dd), for the due words. */
		today: string;
		leader?: GearLeader;
		message?: string | null;
		/** The leader may open the Faults tab: the open-faults number becomes a link to it. */
		canFaults?: boolean;
	} = $props();

	type Show = '' | 'attention' | 'due' | 'archived';
	let show = $state<Show>('');
	let job = $state('');
	let room = $state('');
	let q = $state('');
	let open = $state(false);
	let editing = $state<GearItemPrivate | null>(null);
	let saved = $state('');

	const wrong = (i: GearItem) => i.state !== 'working' || !!faults[i.id];
	const dueState = (i: GearItem) => (due[i.id] ? upkeepState(due[i.id].nextDue, today) : null);
	const dueSoon = (i: GearItem) => {
		const s = dueState(i);
		return s !== null && s !== 'later';
	};
	const archivedView = $derived(show === 'archived' && !!leader);
	const pool = $derived<GearItem[]>(archivedView ? (leader?.archived ?? []) : items);
	const jobs = $derived(GEAR_JOBS.filter((j) => pool.some((i) => i.job === j)));
	const rooms = $derived([...new Set(pool.map((i) => i.room).filter(Boolean))].sort());
	const needing = $derived(items.filter(wrong).length);
	const coming = $derived(items.filter(dueSoon).length);

	const SEVERITY: Record<State, number> = { out: 0, watch: 1, working: 2 };
	const byName = (a: GearItem, b: GearItem) => a.name.localeCompare(b.name);
	const shown = $derived.by(() => {
		const words = q.trim().toLowerCase();
		const rows = pool.filter(
			(i) =>
				(!job || i.job === job) &&
				(!room || i.room === room) &&
				(show !== 'attention' || wrong(i)) &&
				(show !== 'due' || dueSoon(i)) &&
				(!words || i.name.toLowerCase().includes(words))
		);
		// Each narrowed view leads with what matters in it; the whole list is by name.
		if (archivedView) return rows.sort(byName);
		if (show === 'attention')
			return rows.sort((a, b) => SEVERITY[a.state] - SEVERITY[b.state] || byName(a, b));
		if (show === 'due')
			return rows.sort((a, b) => due[a.id].nextDue.localeCompare(due[b.id].nextDue));
		return rows.sort(byName);
	});

	const columns: Column<GearItem>[] = [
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
			minWidth: '10rem',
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
			key: 'next',
			label: 'Next upkeep',
			type: 'chip',
			role: 'hide',
			minWidth: '10.5rem',
			value: (i) => (due[i.id] ? upkeepWords(due[i.id].nextDue, today) : ''),
			tone: (i) => {
				const s = dueState(i);
				return s === 'overdue' ? 'warn' : s === 'later' ? 'neutral' : 'info';
			}
		},
		{
			key: 'faults',
			label: 'Open faults',
			type: 'number',
			role: 'hide',
			value: (i) => faults[i.id] || null
		}
	];

	const filters = $derived([
		...(jobs.length > 1
			? [
					{
						key: 'job',
						label: 'Job',
						any: 'Any job',
						value: job,
						onpick: (v: string) => (job = v),
						options: jobs.map((j) => ({
							value: j,
							label: GEAR_JOB_WORDS[j],
							count: pool.filter((i) => i.job === j).length
						}))
					}
				]
			: []),
		...(rooms.length > 1
			? [
					{
						key: 'room',
						label: 'Room',
						any: 'Any room',
						value: room,
						onpick: (v: string) => (room = v),
						options: rooms.map((r) => ({
							value: r,
							label: r,
							count: pool.filter((i) => i.room === r).length
						}))
					}
				]
			: [])
	]);
	const filtering = $derived(!!(show || job || room || q.trim()));
	/** A leader's private view of an item: the list's row plus the notes only leaders are sent. */
	const privateOf = (i: GearItem): GearItemPrivate => ({ ...i, notes: leader?.notes[i.id] ?? '' });
	function edit(item: GearItem | null) {
		editing = item ? privateOf(item) : null;
		saved = '';
		open = true;
	}
	/** Opens the empty form (the page header's "Add gear"). */
	export function add() {
		edit(null);
	}
	function clear() {
		show = '';
		job = room = q = '';
	}
</script>

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

{#snippet rowActions(item: GearItem)}
	{#if archivedView}
		<form method="post" action="?/unarchive" use:enhance>
			<input type="hidden" name="id" value={item.id} />
			<Button type="submit" size="sm" variant="secondary" aria-label="Bring back {item.name}">
				Bring back
			</Button>
		</form>
	{:else}
		<!-- A phone row keeps its two actions at the row's end; the card is the row's own link. -->
		<IconButton icon="edit" label="Edit {item.name}" onclick={() => edit(item)} />
		<form method="post" action="?/archive" use:enhance>
			<input type="hidden" name="id" value={item.id} />
			<IconButton type="submit" icon="archive" label="Archive {item.name}" />
		</form>
	{/if}
{/snippet}

<DataTable
	{columns}
	rows={shown}
	rowKey={(i) => i.id}
	caption={archivedView ? 'Archived gear' : 'Gear'}
	href={(i) => (archivedView ? null : gearHref(i.id))}
	phoneFacts={2}
	rowmenu={leader
		? (i) =>
				archivedView
					? false
					: [
							[
								{ label: 'Edit', icon: 'edit', onselect: () => edit(i) },
								{ label: 'Open the card', icon: 'external', href: gearHref(i.id) }
							],
							[
								{
									label: 'Archive',
									icon: 'archive',
									onselect: () => menuAction('?/archive', { id: i.id })
								}
							]
						]
		: undefined}
	{...leader ? { rowActions } : {}}
>
	{#snippet toolbar()}
		<FilterBar
			label="Search and filter the gear"
			tour="gear-filters"
			searchLabel="Find gear by name"
			placeholder="Find gear by name"
			bind:q
			{filters}
			count={filtering ? `${shown.length} of ${pool.length}` : undefined}
		>
			{#snippet lead()}
				<ViewMenu
					options={[
						{ value: 'all', label: 'All', count: items.length },
						{ value: 'attention', label: 'Needs attention', count: needing },
						{ value: 'due', label: 'Due soon', count: coming },
						...(leader
							? [{ value: 'archived', label: 'Archived', count: leader.archived.length }]
							: [])
					]}
					value={show || 'all'}
					onpick={(v) => (show = v === 'all' ? '' : (v as typeof show))}
				/>
			{/snippet}
		</FilterBar>
	{/snippet}
	{#snippet cell(item, col)}
		{#if col.key === 'name'}
			<span
				class="item"
				class:lead={!!leader}
				data-tour={item.id === shown[0]?.id ? 'gear-item' : undefined}
			>
				<GearTile
					plain
					kind={item.kind}
					job={item.job}
					size={36}
					photo={photos[item.photo] ?? null}
				/>
				<span class="words">
					<span class="name">{item.name}</span>
					<!-- Tablet and small laptop: Room and Job fold into this line (their columns are wide only). -->
					<span class="sub">{[item.room, jobWords(item.job)].filter(Boolean).join(' · ')}</span>
					<!-- The phone row's one status line; from 720px the columns say all of this. -->
					<span class="line">
						{#if item.state !== 'working'}<GearState state={item.state} quiet />{/if}
						<span class="facts">
							{#if item.room}<span>{item.room}</span>{/if}
							{#if faults[item.id]}
								<span>{faults[item.id]} open {faults[item.id] === 1 ? 'fault' : 'faults'}</span>
							{:else if due[item.id]}
								<span>{upkeepWords(due[item.id].nextDue, today)}</span>
							{/if}
						</span>
					</span>
				</span>
			</span>
		{:else if col.key === 'state'}
			{#if item.state !== 'working'}<GearState state={item.state} quiet />{/if}
		{:else if col.key === 'faults' && canFaults && faults[item.id]}
			<a class="open" href="/my/gear/faults?item={item.id}">{faults[item.id]}</a>
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if archivedView && !q.trim()}
			<EmptyState kind="nobody" title="Nothing is archived" icon="archive">
				An item you archive waits here and can come back. Nothing is deleted.
			</EmptyState>
		{:else if items.length === 0 && leader}
			<EmptyState kind="first" title="No gear yet" icon="layers">
				Add the first item, then print its sticker so the team can scan it in the booth.
				{#snippet action()}
					<Button type="button" icon="plus" onclick={() => edit(null)}>Add gear</Button>
				{/snippet}
			</EmptyState>
		{:else if items.length === 0}
			<EmptyState kind="nobody" title="No gear listed yet" icon="layers">
				A leader adds the equipment under Setup, then it shows here with its sticker code.
			</EmptyState>
		{:else if show === 'attention' && !job && !room && !q.trim()}
			<EmptyState kind="done" title="Everything is working">
				Nothing is out of action, on watch or waiting on a fault.
			</EmptyState>
		{:else if show === 'due' && !job && !room && !q.trim()}
			<EmptyState kind="done" title="No upkeep due soon">
				Nothing on an item is due in the next two weeks.
			</EmptyState>
		{:else}
			<EmptyState kind="filtered" onclear={clear}>Try another name, job or room.</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<p class="visually-hidden" role="status">{shown.length} items shown</p>

{#if leader}
	<GearForm
		bind:open
		item={editing}
		guides={leader.guides}
		library={leader.library}
		ports={editing ? (leader.ports[editing.id] ?? []) : []}
		portsStamp={editing ? (leader.portStamps[editing.id] ?? '') : ''}
		copyFrom={items
			.filter((i) => leader.ports[i.id]?.length)
			.map((i) => ({ id: i.id, name: i.name, ports: leader.ports[i.id] }))}
		onsaved={(m) => (saved = m)}
	/>
{/if}

<style>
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
		gap: 0 var(--s-3);
	}
	.open {
		font-weight: var(--w-semi);
		color: var(--warn);
	}
	@media (max-width: 719.98px) {
		.item {
			padding: var(--s-1) 0;
		}
		/* A leader's Edit and Archive sit at the row's end: the words stop short of them. */
		.item.lead {
			padding-right: calc(var(--s-10) * 2 + var(--s-3));
		}
		.line {
			display: flex;
		}
	}
</style>
