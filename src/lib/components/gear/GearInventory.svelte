<script lang="ts">
	// The equipment list (docs/DESIGN.md "Gear list"): ONE inventory. From 720px a dense table
	// (name, room, job, state, next upkeep, open faults) with its toolbar in the same card: three
	// chips that narrow it (All, Needs attention, Due soon), a search box and the Job and Room
	// dropdowns. On a phone each row is the kit's list row: the item's tile and name, its state
	// lamp, one muted line and a chevron. The state lamp is `GearState` (never red or green);
	// upkeep words are neutral, amber only once a job is overdue.
	import { DataTable, EmptyState, FilterBar, Chip, ChipRow } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/data-table.js';
	import { upkeepState, upkeepWords } from '#lib/gear-upkeep.js';
	import {
		gearHref,
		GEAR_JOBS,
		GEAR_JOB_WORDS,
		jobWords,
		type GearItem,
		type GearState as State
	} from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';

	export type GearDue = { nextDue: string; what: string; jobs: number };

	let {
		items,
		faults = {},
		photos = {},
		due = {},
		today
	}: {
		items: GearItem[];
		faults?: Record<string, number>;
		/** Library photos by the `media:<id>` an item holds. */
		photos?: Record<string, GearPhoto>;
		/** The soonest upkeep job on each item, by item id. */
		due?: Record<string, GearDue>;
		/** The church's today (yyyy-MM-dd), for the due words. */
		today: string;
	} = $props();

	type Show = '' | 'attention' | 'due';
	let show = $state<Show>('');
	let job = $state('');
	let room = $state('');
	let q = $state('');

	const wrong = (i: GearItem) => i.state !== 'working' || !!faults[i.id];
	const dueState = (i: GearItem) => (due[i.id] ? upkeepState(due[i.id].nextDue, today) : null);
	const dueSoon = (i: GearItem) => {
		const s = dueState(i);
		return s !== null && s !== 'later';
	};
	const jobs = $derived(GEAR_JOBS.filter((j) => items.some((i) => i.job === j)));
	const rooms = $derived([...new Set(items.map((i) => i.room).filter(Boolean))].sort());
	const needing = $derived(items.filter(wrong).length);
	const coming = $derived(items.filter(dueSoon).length);

	const SEVERITY: Record<State, number> = { out: 0, watch: 1, working: 2 };
	const byName = (a: GearItem, b: GearItem) => a.name.localeCompare(b.name);
	const shown = $derived.by(() => {
		const words = q.trim().toLowerCase();
		const rows = items.filter(
			(i) =>
				(!job || i.job === job) &&
				(!room || i.room === room) &&
				(show !== 'attention' || wrong(i)) &&
				(show !== 'due' || dueSoon(i)) &&
				(!words || i.name.toLowerCase().includes(words))
		);
		// Each narrowed view leads with what matters in it; the whole list is by name.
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
			minWidth: '9rem',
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
							count: items.filter((i) => i.job === j).length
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
							count: items.filter((i) => i.room === r).length
						}))
					}
				]
			: [])
	]);
	const filtering = $derived(!!(show || job || room || q.trim()));
	function clear() {
		show = '';
		job = room = q = '';
	}
</script>

<DataTable
	{columns}
	rows={shown}
	rowKey={(i) => i.id}
	caption="Gear"
	href={(i) => gearHref(i.id)}
	phoneFacts={2}
>
	{#snippet toolbar()}
		<FilterBar
			label="Search and filter the gear"
			tour="gear-filters"
			searchLabel="Find gear by name"
			placeholder="Find gear by name"
			bind:q
			{filters}
			count={filtering ? `${shown.length} of ${items.length}` : undefined}
		>
			{#snippet lead()}
				<ChipRow label="Which gear to show">
					<Chip
						label="All"
						count={items.length}
						selected={show === ''}
						onclick={() => (show = '')}
					/>
					<Chip
						label="Needs attention"
						icon="alert"
						count={needing}
						selected={show === 'attention'}
						onclick={() => (show = show === 'attention' ? '' : 'attention')}
					/>
					<Chip
						label="Due soon"
						icon="wrench"
						count={coming}
						selected={show === 'due'}
						onclick={() => (show = show === 'due' ? '' : 'due')}
					/>
				</ChipRow>
			{/snippet}
		</FilterBar>
	{/snippet}
	{#snippet cell(item, col)}
		{#if col.key === 'name'}
			<span class="item" data-tour={item.id === shown[0]?.id ? 'gear-item' : undefined}>
				<GearTile kind={item.kind} job={item.job} size={36} photo={photos[item.photo] ?? null} />
				<span class="words">
					<span class="name">{item.name}</span>
					<!-- Tablet and small laptop: Room and Job fold into this line (their columns are wide only). -->
					<span class="sub">{[item.room, jobWords(item.job)].filter(Boolean).join(' · ')}</span>
					<!-- The phone row's one status line; from 720px the columns say all of this. -->
					<span class="line">
						<GearState state={item.state} quiet />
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
			<GearState state={item.state} quiet />
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if items.length === 0}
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
		gap: 0 var(--s-2);
	}
	.facts span + span::before {
		content: '·';
		content: '·' / '';
		margin-right: var(--s-2);
		color: var(--ink3);
	}
	@media (max-width: 719.98px) {
		.item {
			padding: var(--s-1) 0;
		}
		.line {
			display: flex;
		}
	}
	@media (min-width: 1280px) {
		.name {
			white-space: nowrap;
		}
	}
</style>
