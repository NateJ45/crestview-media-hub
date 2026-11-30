<script lang="ts">
	// The volunteers' equipment list: filters by job, room and "Needs attention", then rows
	// grouped by room (icon, name, job, and a status only when something is wrong: a Working item
	// says nothing). 56px rows, the first useful item on the first screen (docs/DESIGN.md
	// "Gear list"). Rows glide to their places when a filter changes.
	import { fade } from 'svelte/transition';

	import { Card, EmptyState, FilterBar } from '#lib/components/ui/index.js';
	import { gearHref, GEAR_JOBS, GEAR_JOB_WORDS, jobWords, type GearItem } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';

	let { items, faults = {} }: { items: GearItem[]; faults?: Record<string, number> } = $props();

	let job = $state('');
	let room = $state('');
	let attention = $state('');
	let q = $state('');

	const wrong = (i: GearItem) => i.state !== 'working' || !!faults[i.id];
	const jobs = $derived(GEAR_JOBS.filter((j) => items.some((i) => i.job === j)));
	const rooms = $derived([...new Set(items.map((i) => i.room).filter(Boolean))].sort());
	const shown = $derived(
		items.filter(
			(i) =>
				(!job || i.job === job) &&
				(!room || i.room === room) &&
				(!attention || wrong(i)) &&
				(!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase()))
		)
	);
	// One section per room, the unplaced items last; items with trouble first inside it.
	const groups = $derived.by(() => {
		const by = new Map<string, GearItem[]>();
		for (const i of shown) by.set(i.room, [...(by.get(i.room) ?? []), i]);
		return [...by.entries()]
			.sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
			.map(([name, rows]) => ({
				name: name || 'No room set',
				rows: [...rows].sort((x, y) => Number(wrong(y)) - Number(wrong(x)))
			}));
	});
	const needing = $derived(items.filter(wrong).length);
	const filters = $derived([
		...(needing
			? [
					{
						key: 'attention',
						label: 'Status',
						any: 'Everything',
						value: attention,
						onpick: (v: string) => (attention = v),
						options: [{ value: 'yes', label: 'Has a fault', count: needing }]
					}
				]
			: []),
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
	const quick = () => (prefersReducedMotion() ? 0 : 160);
	const openWords = (n: number) => `${n} open ${n === 1 ? 'fault' : 'faults'}`;
</script>

<FilterBar
	label="Search and filter the gear"
	tour="gear-filters"
	searchLabel="Find gear by name"
	placeholder="Find gear by name"
	bind:q
	{filters}
/>

<p class="visually-hidden" role="status">{shown.length} items shown</p>

{#if shown.length === 0}
	<Card>
		<EmptyState title={items.length ? 'Nothing matches' : 'No gear listed yet'} icon="list">
			{items.length
				? 'Try another name, job or room.'
				: 'A coordinator adds the equipment under Setup, then it shows here.'}
		</EmptyState>
	</Card>
{:else}
	{#each groups as g, gi (g.name)}
		<section class="room" aria-labelledby="room-{gi}">
			<h2 id="room-{gi}">{g.name} <span class="n">{g.rows.length}</span></h2>
			<ul class="rows">
				{#each g.rows as item, n (item.id)}
					<li
						data-tour={gi === 0 && n === 0 ? 'gear-item' : undefined}
						animate:listFlip
						in:fade={{ duration: quick() }}
					>
						<a class="gc" class:out={item.state === 'out'} href={gearHref(item.id)}>
							<GearTile kind={item.kind} job={item.job} size={40} />
							<span class="text">
								<span class="name">{item.name}</span>
								<span class="meta">{jobWords(item.job)}</span>
							</span>
							{#if wrong(item)}
								<span class="lamps">
									{#if item.state !== 'working'}<GearState state={item.state} />{/if}
									{#if faults[item.id]}<span class="open">{openWords(faults[item.id])}</span>{/if}
								</span>
							{/if}
							<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
{/if}

<style>
	.room {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.room h2 {
		margin: 0;
		font-size: var(--t-md);
	}
	.n {
		margin-left: var(--s-1);
		color: var(--ink3);
		font-weight: 600;
		font-size: var(--t-sm);
	}
	/* Rows fill the width: as many columns as fit, every row 56px tall. */
	.rows {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: 1px;
		margin: 0;
		padding: 0;
		list-style: none;
		background: var(--ln);
		border-radius: var(--r-lg);
		overflow: hidden;
		box-shadow: var(--e-1);
	}
	li {
		display: flex;
		min-width: 0;
		background: var(--sf);
	}
	.gc {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: 56px;
		padding: var(--s-2) var(--s-3);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-2) var(--press);
	}
	.gc.out {
		box-shadow: inset 4px 0 0 var(--ink);
	}
	@media (hover: hover) {
		.gc:hover {
			background: var(--sf2);
		}
	}
	.gc:active {
		background: var(--sf2);
	}
	.gc:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		font-weight: 650;
		line-height: 1.25;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.lamps {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
	}
	.open {
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--warn);
	}
	.chev {
		display: inline-flex;
		color: var(--ink3);
	}
	@media (prefers-reduced-motion: reduce) {
		.gc {
			transition: none;
		}
	}
</style>
