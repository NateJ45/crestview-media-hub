<script lang="ts">
	// The volunteers' equipment list (docs/DESIGN.md "Gear list"): filters, then a "Needs a look"
	// strip for anything not Working or with an open fault, then each room as one short list per
	// job (Sound, ProPresenter, Camera...) side by side. The job is the heading, so rows carry only
	// the name, a small kind icon and, when something is wrong, a short word. On a phone the rooms
	// and their job lists fold; filtering or searching opens everything; the person's taps win.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	import { Card, EmptyState, FilterBar } from '#lib/components/ui/index.js';
	import {
		gearHref,
		GEAR_JOBS,
		GEAR_JOB_WORDS,
		jobWords,
		type GearItem,
		type GearJob
	} from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import { sem } from '#lib/semantics.js';
	import Icon from '../Icon.svelte';
	import GearIcon from './GearIcon.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import type { GearPhoto } from '#lib/server/gear.js';

	let {
		items,
		faults = {},
		photos = {}
	}: {
		items: GearItem[];
		faults?: Record<string, number>;
		/** Library photos by the `media:<id>` an item holds. */
		photos?: Record<string, GearPhoto>;
	} = $props();

	let job = $state('');
	let room = $state('');
	let attention = $state('');
	let q = $state('');
	let phone = $state(false);
	let toggled = $state<Record<string, boolean>>({});
	onMount(() => {
		phone = matchMedia('(max-width: 719.98px)').matches;
	});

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
	const byName = (a: GearItem, b: GearItem) => a.name.localeCompare(b.name);
	const JOB_ORDER: (GearJob | '')[] = [...GEAR_JOBS, ''];
	// One section per room (the unplaced last), and inside it one list per job in the usual order.
	const groups = $derived.by(() => {
		const by = new Map<string, GearItem[]>();
		for (const i of shown) by.set(i.room, [...(by.get(i.room) ?? []), i]);
		return [...by.entries()]
			.sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
			.map(([name, rows]) => ({
				name: name || 'No room set',
				count: rows.length,
				lists: JOB_ORDER.map((j) => ({
					job: j,
					rows: rows.filter((r) => r.job === j).sort(byName)
				})).filter((l) => l.rows.length)
			}));
	});
	// The strip: everything that needs a look, out of action first. Not while the filter already
	// shows only those.
	const needs = $derived(
		attention
			? []
			: shown
					.filter(wrong)
					.sort((a, b) => Number(b.state === 'out') - Number(a.state === 'out') || byName(a, b))
	);
	const needing = $derived(items.filter(wrong).length);
	const filtering = $derived(!!(job || room || attention || q.trim()));
	// Desktop: always open. Phone: the first room and its first list start open (everything when
	// the list is short), the rest fold to a header with a count.
	const opened = (key: string, first: boolean) =>
		!phone || filtering || (toggled[key] ?? (items.length <= 12 || first));
	const remember = (key: string) => (e: Event) => {
		if (phone && !filtering) toggled[key] = (e.currentTarget as HTMLDetailsElement).open;
	};
	// On a desktop a heading is only a heading: a click must not fold it.
	const keepOpen = (e: MouseEvent) => {
		if (!phone) e.preventDefault();
	};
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
	// The short word a row carries in its list; the strip above says it in full.
	const flagOf = (i: GearItem) =>
		i.state === 'out' ? 'Out' : i.state === 'watch' ? 'Watch it' : faults[i.id] ? 'Fault' : '';
	const jobSem = (j: GearJob | '') =>
		j ? sem(`job-${j}`) : { icon: 'list' as const, label: jobWords('') };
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
				: 'A leader adds the equipment under Setup, then it shows here.'}
		</EmptyState>
	</Card>
{:else}
	{#if needs.length}
		<section class="needs" aria-labelledby="gear-needs" transition:fade={{ duration: quick() }}>
			<h2 id="gear-needs">
				<span class="warn-icon"><Icon name="alert" size={18} /></span>
				Needs a look <span class="n">{needs.length}</span>
			</h2>
			<ul class="needs-rows">
				{#each needs as item (item.id)}
					<li animate:listFlip>
						<a class="nr" class:out={item.state === 'out'} href={gearHref(item.id)}>
							<GearTile
								kind={item.kind}
								job={item.job}
								size={36}
								photo={photos[item.photo] ?? null}
							/>
							<span class="text">
								<span class="name">{item.name}</span>
								<span class="meta">{item.room || 'No room set'} · {jobWords(item.job)}</span>
							</span>
							<span class="lamps">
								{#if item.state !== 'working'}<GearState state={item.state} />{/if}
								{#if faults[item.id]}<span class="open">{openWords(faults[item.id])}</span>{/if}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#each groups as g, gi (g.name)}
		<details class="room" open={opened(g.name, gi === 0)} ontoggle={remember(g.name)}>
			<summary onclick={keepOpen}>
				<h2 id="room-{gi}">{g.name} <span class="n">{g.count}</span></h2>
				<span class="fold" aria-hidden="true"><Icon name="chevron" size={20} /></span>
			</summary>
			<div class="lists">
				{#each g.lists as l, li (l.job)}
					{@const s = jobSem(l.job)}
					{@const key = `${g.name}/${l.job}`}
					<details
						class="job"
						open={opened(key, li === 0)}
						ontoggle={remember(key)}
						style:--jc={l.job ? `var(--${l.job})` : 'var(--ink2)'}
						style:--jbg={l.job ? `var(--${l.job}bg)` : 'var(--sf2)'}
					>
						<summary onclick={keepOpen}>
							<span class="badge"><Icon name={s.icon} size={18} /></span>
							<h3>{s.label}</h3>
							<span class="n">{l.rows.length}</span>
							<span class="fold" aria-hidden="true"><Icon name="chevron" size={18} /></span>
						</summary>
						<ul class="rows">
							{#each l.rows as item, n (item.id)}
								{@const flag = flagOf(item)}
								<li
									data-tour={gi === 0 && li === 0 && n === 0 ? 'gear-item' : undefined}
									animate:listFlip
									in:fade={{ duration: quick() }}
								>
									<a class="gc" class:out={item.state === 'out'} href={gearHref(item.id)}>
										<span class="kind"><GearIcon kind={item.kind} size={18} /></span>
										<span class="name">{item.name}</span>
										{#if flag}
											<span class="flag"><Icon name="alert" size={14} />{flag}</span>
										{/if}
									</a>
								</li>
							{/each}
						</ul>
					</details>
				{/each}
			</div>
		</details>
	{/each}
{/if}

<style>
	h2 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-md);
	}
	.n {
		color: var(--ink3);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	summary {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		list-style: none;
		cursor: default;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.fold {
		margin-left: auto;
		display: none;
		color: var(--ink3);
		transition: transform var(--dur-2) var(--ease-out);
	}
	details[open] > summary .fold {
		transform: rotate(90deg);
	}

	/* Needs a look: a calm strip, amber only on the icon, the edge and the words. */
	.needs {
		margin-bottom: var(--s-5);
	}
	.warn-icon {
		display: inline-flex;
		color: var(--warn);
	}
	.needs-rows {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.needs-rows li {
		display: flex;
		min-width: 0;
	}
	.nr {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow:
			var(--e-1),
			inset 3px 0 0 var(--warn);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-2) var(--press);
	}
	.nr.out {
		box-shadow:
			var(--e-1),
			inset 4px 0 0 var(--ink);
	}
	.text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.lamps {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: var(--s-h);
	}
	.open {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--warn);
	}

	/* A room: its heading, then one list per job, as many side by side as fit. */
	.room + .room {
		margin-top: var(--s-5);
	}
	.room > summary {
		min-height: var(--tap);
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		align-items: start;
		gap: var(--gutter, var(--s-3));
		margin-top: var(--s-2);
	}
	.job {
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow: hidden;
	}
	.job > summary {
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.job:not([open]) > summary {
		border-bottom: 0;
	}
	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		border-radius: var(--r-sm);
		background: var(--jbg);
		color: var(--jc);
	}
	h3 {
		margin: 0;
		font-size: inherit;
		font-weight: var(--w-bold);
	}
	.rows {
		margin: 0;
		padding: var(--s-1) 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		min-width: 0;
	}
	.gc {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-2) var(--press);
	}
	.gc.out {
		box-shadow: inset 4px 0 0 var(--ink);
	}
	.kind {
		display: inline-flex;
		flex: none;
		color: var(--ink3);
	}
	.name {
		flex: 1;
		min-width: 0;
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.flag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--warn);
		white-space: nowrap;
	}
	.gc.out .flag {
		color: var(--ink);
	}
	@media (hover: hover) {
		.gc:hover,
		.nr:hover {
			background: var(--sf2);
		}
	}
	.gc:active,
	.nr:active {
		background: var(--sf2);
	}
	.gc:focus-visible,
	.nr:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}

	/* Phone: rooms and job lists are tappable headers with their counts. */
	@media (max-width: 719.98px) {
		summary {
			cursor: pointer;
		}
		.fold {
			display: inline-flex;
		}
		.room:not([open]) > summary {
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
			padding-inline: var(--s-4);
		}
		.job > summary {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.gc,
		.nr,
		.fold {
			transition: none;
		}
	}
</style>
