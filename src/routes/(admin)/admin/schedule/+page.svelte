<script lang="ts">
	// The Schedule: the grid is the product. One row per Sunday, one column per job; each cell
	// shows who is on, plus only the exception: "Confirmed", "<name> can't make it", or a plain
	// "Fill" where nobody is. A name alone means not yet (one legend line in the Toolbar).
	// Clicking a Sunday (the date button is the keyboard route) opens a side panel with that
	// Sunday's six jobs, standby, learning, away and note, so the grid stays on screen. Every
	// save still goes through EditCell and the Sheet's `expected` check. Below 720px each Sunday
	// is a card. From 720px a service switch (Both, Traditional, Contemporary; ?service=) narrows
	// the grid to one service's jobs plus Photo and Video, so it fits a 1280 screen unscrolled.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SERVICE_SLOT_KEYS, NOT_NEEDED, isCreativeSlot, type SlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { rise, vtName } from '#lib/motion.js';
	import { edgeFade } from '#lib/edge-fade.js';
	import {
		Badge,
		Button,
		Card,
		DetailPanel,
		EmptyState,
		Field,
		JobCell,
		Segmented,
		StatusMark,
		Toolbar
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import SupervisionCard from '#lib/components/minors/SupervisionCard.svelte';
	import EditCell from '../EditCell.svelte';
	import GapCover from '#lib/components/admin/GapCover.svelte';
	import ScheduleBoard from './ScheduleBoard.svelte';
	import { rowLabel } from '../format.js';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	type Svc = (typeof data.services)[number];

	let { data }: PageProps = $props();
	const now = Date.now();

	const edits = new CellEdits();
	let filter = $state('all');
	// Grid or board lives in the URL (?view=board), so the server draws the right one.
	const layout = $derived(page.url.searchParams.get('view') === 'board' ? 'board' : 'grid');
	function setLayout(v: string) {
		const u = new URL(page.url.href);
		if (v === 'board') u.searchParams.set('view', 'board');
		else u.searchParams.delete('view');
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	let showEarlier = $state(false);

	// The grid box scrolls sideways when the columns do not fit: a worded "More columns" button
	// on the head scrolls on (the fade alone was too quiet a cue).
	let gridBox = $state<HTMLElement>();
	let gridMore = $state(false);
	function gridMeasure() {
		if (!gridBox) return;
		gridMore = gridBox.scrollLeft < gridBox.scrollWidth - gridBox.clientWidth - 2;
	}
	function gridOn() {
		if (!gridBox) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const first = gridBox.querySelector('th');
		gridBox.scrollBy({
			left: Math.max(160, gridBox.clientWidth - (first?.offsetWidth ?? 0) - 48),
			behavior: calm ? 'auto' : 'smooth'
		});
	}
	$effect(() => {
		if (!gridBox) return;
		void gridKeys;
		gridMeasure();
		const ro = new ResizeObserver(gridMeasure);
		ro.observe(gridBox);
		return () => ro.disconnect();
	});
	// A phone shows the next few Sundays, the rest one tap away (the grid has them all).
	const PHONE_ROWS = 4;
	let allOnPhone = $state(false);
	let selId = $state<string | null>(null);
	let panelOpen = $state(false);

	// The six service jobs, then Photo and Video only when the Sheet has those columns (contract 1.7).
	const slotKeys = $derived<SlotKey[]>([...SERVICE_SLOT_KEYS, ...data.creativeSlots]);

	// Which service's columns the grid shows. In the URL, so a shared link keeps it.
	type SvcPick = 'both' | 'Traditional' | 'Contemporary';
	const svcPick = $derived<SvcPick>(
		({ trad: 'Traditional', cont: 'Contemporary' } as const)[
			page.url.searchParams.get('service') as 'trad' | 'cont'
		] ?? 'both'
	);
	function setService(v: string) {
		const u = new URL(page.url.href);
		if (v === 'Traditional') u.searchParams.set('service', 'trad');
		else if (v === 'Contemporary') u.searchParams.set('service', 'cont');
		else u.searchParams.delete('service');
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	// Photo and Video are whole-Sunday jobs: they belong to either service.
	const gridKeys = $derived<SlotKey[]>(
		svcPick === 'both'
			? slotKeys
			: slotKeys.filter((k) => SLOT_INFO[k].service === svcPick || isCreativeSlot(k))
	);
	/** The gaps the grid can see: all six jobs, or the picked service's. */
	const gapsShown = (s: Svc) =>
		gridKeys.filter((k) => !isCreativeSlot(k) && s.slots[k] === '').length;

	function slotOptions(slot: SlotKey) {
		// Photo and Video: nobody or a name. There is no "Needed" or "Not needed" for them.
		if (isCreativeSlot(slot)) {
			return [
				{ value: '', label: 'Nobody' },
				...(data.choices.slots?.[slot]?.length ? data.choices.slots[slot]! : data.names)
					.filter((v) => v !== '' && v !== NOT_NEEDED)
					.map((v) => ({ value: v, label: v }))
			];
		}
		const list = data.choices.slots?.[slot]?.length
			? data.choices.slots[slot]!
			: [NOT_NEEDED, ...data.names];
		return [
			{ value: '', label: 'Needed' },
			...list.filter((v) => v !== '').map((v) => ({ value: v, label: shown(v) }))
		];
	}
	const personOptions = $derived([
		{ value: '', label: 'Nobody' },
		...data.names.map((n) => ({ value: n, label: n }))
	]);
	const options = $derived(Object.fromEntries(slotKeys.map((k) => [k, slotOptions(k)])));
	const groupStart = $derived(
		new Set(
			gridKeys.filter(
				(k, i) => i > 0 && SLOT_INFO[k].service !== SLOT_INFO[gridKeys[i - 1]].service
			)
		)
	);

	// Gaps are the six service jobs only: an empty Photo or Video is nobody doing it.
	const gapsIn = (s: Svc) => SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').length;
	// Gaps are only ever counted on Sundays still to come.
	const withGaps = $derived(data.services.filter((s) => gapsIn(s) > 0));
	const all = $derived(showEarlier ? [...data.earlier, ...data.services] : data.services);
	const shownServices = $derived(filter === 'gaps' ? withGaps : all);
	const sel = $derived(all.find((s) => s.id === selId) ?? null);
	const selIdx = $derived(shownServices.findIndex((s) => s.id === selId));
	// One anchor (and one shared-element name) per date, on its first service.
	const firstOfDate = $derived(
		new Set(all.filter((s, i) => all.findIndex((x) => x.date === s.date) === i).map((s) => s.id))
	);

	/** How the Sunday's filled jobs stand: said "I'll be there", not yet, and still needed. */
	function tally(s: Svc) {
		const st = Object.values(data.states[s.id] ?? {});
		return {
			confirmed: st.filter((x) => x?.status === 'confirmed').length,
			notYet: st.filter((x) => x?.status === 'not-yet').length,
			needed: gapsIn(s)
		};
	}

	/** The one quiet line under a Sunday's date: how its filled jobs stand. Standby, learning,
	 *  away and the note are in the Sunday's panel, not here. */
	function summary(s: Svc): string {
		const t = tally(s);
		const out: string[] = [];
		if (s.special) out.push('Special');
		if (t.confirmed) out.push(`${t.confirmed} confirmed`);
		if (t.notYet) out.push(`${t.notYet} not yet`);
		return out.join(', ');
	}
	const open = (id: string) => {
		selId = id;
		panelOpen = true;
	};
	const step = (by: -1 | 1) => {
		const next = shownServices[selIdx + by];
		if (next) selId = next.id;
	};
	const unsavedCell = (key: string, server: string) =>
		key in edits.drafts && edits.drafts[key] !== edits.expected(key, server);

	// A link from the overview ("Fill Sun, Nov 29") lands on that Sunday with its panel open.
	onMount(() => {
		const m = /^#week-(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
		const found = m && data.services.find((s) => s.date === m[1]);
		if (found) open(found.id);
	});
</script>

<AdminHeader>
	{#snippet actions()}
		{#if withGaps.length}
			<Button data-tour="fill-gap" icon="calendar" onclick={() => open(withGaps[0].id)}>
				Fill the next gap
			</Button>
		{/if}
	{/snippet}
	{#snippet meta()}
		{#if edits.unsaved > 0}
			<span in:rise={{ y: 4 }}>
				<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>
			</span>
		{/if}
	{/snippet}
</AdminHeader>

<SupervisionCard flags={data.supervision} />

{#if data.services.length === 0}
	<Card>
		<EmptyState title="No Sundays in the rota copy for the next eight weeks" icon="calendar">
			Add the Sundays in the Schedule tab of the Sheet; they show up here a few seconds later.
		</EmptyState>
	</Card>
{:else}
	<div class="sched">
		<Toolbar label="Schedule view">
			{#snippet start()}
				<Segmented
					name="sched-view"
					tour="schedule-view"
					legend="Which Sundays to show"
					bind:value={filter}
					options={[
						{ value: 'all', label: `All (${data.services.length})` },
						{ value: 'gaps', label: `With gaps (${withGaps.length})` }
					]}
				/>
				<Segmented
					name="sched-layout"
					legend="How to show the Schedule"
					value={layout}
					onchange={setLayout}
					options={[
						{ value: 'grid', label: 'Grid' },
						{ value: 'board', label: 'Board' }
					]}
				/>
				{#if data.earlier.length && filter === 'all'}
					<Button
						size="sm"
						variant="quiet"
						icon="clock"
						aria-pressed={showEarlier}
						onclick={() => (showEarlier = !showEarlier)}
					>
						{showEarlier ? 'Hide earlier Sundays' : `Show earlier Sundays (${data.earlier.length})`}
					</Button>
				{/if}
			{/snippet}
			{#snippet trail()}
				{#if layout === 'grid'}
					<span class="svc-pick">
						<Segmented
							name="sched-service"
							legend="Which service's jobs to show"
							value={svcPick}
							onchange={setService}
							options={[
								{ value: 'both', label: 'Both' },
								{ value: 'Traditional', label: 'Traditional' },
								{ value: 'Contemporary', label: 'Contemporary' }
							]}
						/>
					</span>
				{/if}
			{/snippet}
		</Toolbar>
		<p class="adm-meta" data-tour="schedule-legend">
			Open a Sunday to change it.{' '}<span class="kbd-only">Enter saves, Esc puts it back.</span>
			<StatusMark>Confirmed</StatusMark> means they said "I'll be there"; a name alone is not yet.
		</p>

		{#if shownServices.length === 0}
			<Card>
				<EmptyState title="No gaps in the next eight weeks" icon="calendar">
					Every job has a name. Show all Sundays to change one.
				</EmptyState>
			</Card>
		{:else if layout === 'board'}
			<ScheduleBoard
				services={shownServices}
				states={data.states}
				today={data.services[0]?.id ?? ''}
				creative={data.creativeSlots}
				{edits}
				onopen={open}
			/>
		{:else}
			<div class="gridwrap">
				<div
					class="adm-grid"
					data-tour="schedule-board"
					use:edgeFade={{ left: false }}
					bind:this={gridBox}
					onscroll={gridMeasure}
				>
					<table>
						<caption class="visually-hidden">
							Schedule, next {data.weeks} weeks{svcPick === 'both' ? '' : `, ${svcPick} service`}
						</caption>
						<thead>
							<tr>
								<th scope="col">Sunday</th>
								{#each gridKeys as k (k)}
									<th scope="col" class:edge={groupStart.has(k)}>
										<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
										<span class="svc">{SLOT_INFO[k].service}</span>
									</th>
								{/each}
							</tr>
						</thead>
						<tbody class:fewer={!allOnPhone}>
							{#each shownServices as s, i (s.id)}
								{@const gaps = gapsShown(s)}
								{@const first = firstOfDate.has(s.id)}
								<!-- Clicking anywhere on the row is a mouse shortcut; the date button is the real control. -->
								<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
								<tr
									id={first ? `week-${s.date}` : undefined}
									class:late={i >= PHONE_ROWS}
									onclick={() => open(s.id)}
								>
									<th scope="row">
										<button
											type="button"
											class="day"
											onclick={(e) => (e.stopPropagation(), open(s.id))}
										>
											<strong
												style:view-transition-name={first ? vtName('week', s.date) : undefined}
											>
												{rowLabel(s, all)}
											</strong>
											<span class="tags">
												{#if gaps > 0}
													<Badge tone="warn">{gaps} needed</Badge>
												{:else}
													<Badge tone="ok">All filled</Badge>
												{/if}
											</span>
											{#if summary(s)}<span class="adm-meta">{summary(s)}</span>{/if}
										</button>
									</th>
									{#each gridKeys as k (k)}
										{@const key = cellKey.slot(s.id, k)}
										{@const v = edits.value(key, s.slots[k] ?? '')}
										{@const st = data.states[s.id]?.[k]}
										<td
											data-label="{SLOT_INFO[k].service} {SLOT_INFO[k].job}"
											class:edge={groupStart.has(k)}
											class:gapcell={v === '' && !isCreativeSlot(k)}
											class:quiet={v === NOT_NEEDED || (v === '' && isCreativeSlot(k))}
										>
											{#if v === ''}
												{#if isCreativeSlot(k)}
													<span class="adm-opt">Add</span>
												{:else}
													<span class="adm-fill">Needed</span>
												{/if}
											{:else}
												<strong class:muted={v === NOT_NEEDED}>{shown(v)}</strong>
												{#if unsavedCell(key, s.slots[k] ?? '')}
													<span class="adm-meta">Not saved yet</span>
												{:else if st}
													{#if st.status === 'confirmed'}
														<StatusMark>Confirmed</StatusMark>
													{:else if st.status === 'cant'}
														<StatusMark tone="bad">{st.who} can't make it</StatusMark>
													{/if}
												{/if}
											{/if}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if gridMore}
					<button type="button" class="more" onclick={gridOn}>
						More columns
						<Icon name="chevron" size={16} stroke={2.4} />
					</button>
				{/if}
			</div>
			{#if shownServices.length > PHONE_ROWS}
				<div class="phone-more">
					<Button variant="secondary" onclick={() => (allOnPhone = !allOnPhone)}>
						{allOnPhone
							? 'Show fewer Sundays'
							: `Show ${shownServices.length - PHONE_ROWS} more Sundays`}
					</Button>
				</div>
			{/if}
		{/if}
	</div>

	<DetailPanel bind:open={panelOpen} title={sel ? rowLabel(sel, all) : 'Sunday'}>
		{#if sel}
			{@const day = rowLabel(sel, all)}
			{@const addKey = cellKey.away(sel.id, '')}
			<div class="panel">
				{#if sel.special}<p><Badge tone="info">Special service</Badge></p>{/if}
				{#each slotKeys as k (k)}
					{@const st = data.states[sel.id]?.[k]}
					{@const gap = data.gaps[`${sel.id}:${k}`]}
					<div class="slot">
						<span class="slot-head">
							<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
							<span class="adm-meta">{SLOT_INFO[k].service}</span>
							{#if st}
								{#if st.status === 'confirmed'}
									<StatusMark>Confirmed</StatusMark>
								{:else if st.status === 'not-yet'}
									<StatusMark tone="neutral">Not yet</StatusMark>
								{:else}
									<StatusMark tone="bad">{st.who} can't make it</StatusMark>
								{/if}
							{/if}
						</span>
						<EditCell
							{edits}
							key={cellKey.slot(sel.id, k)}
							server={sel.slots[k] ?? ''}
							action="?/slot"
							label="{SLOT_INFO[k].service} {SLOT_INFO[k].job}, {day}"
							fields={{ id: sel.id, slot: k }}
							options={options[k]}
							needed={!isCreativeSlot(k)}
							shownValue={isCreativeSlot(k) ? (v) => v || 'Nobody' : shown}
						/>
						{#if gap && !(sel.slots[k] ?? '')}
							<GapCover {gap} canEdit={data.canEdit} showJob={false} {now} lead />
						{/if}
					</div>
				{/each}

				<h3>Standby, learning, away and note</h3>
				<div class="slot">
					<span class="slot-head">Standby</span>
					<EditCell
						{edits}
						key={cellKey.standby(sel.id)}
						server={sel.standby}
						action="?/standby"
						label="Standby, {day}"
						fields={{ id: sel.id }}
						options={personOptions}
					/>
				</div>
				<div class="slot">
					<span class="slot-head">Learning</span>
					<EditCell
						{edits}
						key={cellKey.learning(sel.id)}
						server={sel.learning}
						action="?/learning"
						label="Learning, {day}"
						fields={{ id: sel.id }}
						options={personOptions}
					/>
				</div>
				<div class="slot">
					<span class="slot-head">Away</span>
					<ul class="adm-tags">
						{#each sel.away as p (p)}
							{@const k = cellKey.away(sel.id, p)}
							<li>
								<form
									method="POST"
									action="?/away"
									use:enhance={edits.enhancer(k)}
									class="chip"
									class:gone={!!edits.saved[k]}
								>
									<input type="hidden" name="id" value={sel.id} />
									<input type="hidden" name="person" value={p} />
									<input type="hidden" name="away" value="false" />
									<span>{p}</span>
									<Button
										type="submit"
										variant="quiet"
										aria-label="{p} is away {day}. Remove"
										disabled={!!edits.pending[k] || !!edits.saved[k]}
									>
										{edits.saved[k] ? 'Removed' : edits.pending[k] ? 'Removing' : 'Remove'}
									</Button>
								</form>
								{#if edits.problems[k]}<p class="adm-problem" role="alert" in:rise>
										{edits.problems[k].message}
									</p>{/if}
							</li>
						{:else}
							<li class="adm-meta">Nobody</li>
						{/each}
					</ul>
					<form method="POST" action="?/away" class="add" use:enhance={edits.enhancer(addKey)}>
						<input type="hidden" name="id" value={sel.id} />
						<input type="hidden" name="away" value="true" />
						<Field
							type="select"
							id="away-add"
							label="Add someone who is away"
							name="person"
							options={[
								{ value: '', label: 'Choose a name' },
								...data.names
									.filter((n) => !sel.away.includes(n))
									.map((n) => ({ value: n, label: n }))
							]}
						/>
						<Button type="submit" variant="secondary" disabled={!!edits.pending[addKey]}>
							{edits.pending[addKey] ? 'Adding' : 'Add'}
						</Button>
					</form>
					{#if edits.saved[addKey]}<p class="adm-saved" role="status" in:rise>
							Saved. It shows here in a few seconds.
						</p>{/if}
					{#if edits.problems[addKey]}<p class="adm-problem" role="alert" in:rise>
							{edits.problems[addKey].message}
						</p>{/if}
				</div>
				<div class="slot">
					<span class="slot-head">Note</span>
					<EditCell
						{edits}
						key={cellKey.note(sel.id)}
						server={sel.note}
						action="?/note"
						label="Note, {day}"
						fields={{ id: sel.id }}
					/>
				</div>
			</div>
		{/if}
		{#snippet footer()}
			<Button variant="secondary" disabled={selIdx <= 0} onclick={() => step(-1)}>
				Earlier Sunday
			</Button>
			<Button
				variant="secondary"
				disabled={selIdx < 0 || selIdx >= shownServices.length - 1}
				onclick={() => step(1)}
			>
				Later Sunday
			</Button>
		{/snippet}
	</DetailPanel>
{/if}

<style>
	.sched {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	thead th {
		text-align: left;
		vertical-align: bottom;
		padding: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	.svc {
		display: block;
		margin-left: calc(5px + var(--s-3));
		font-weight: 500;
	}
	tbody th,
	td {
		padding: var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln);
		text-align: left;
		vertical-align: middle;
	}
	tbody tr {
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		tbody tr:hover > * {
			background: var(--sf2);
		}
	}
	.edge {
		border-left: 1px solid var(--ln2);
	}
	/* The date reads on one line where it can (the sticky first column). */
	tbody th {
		min-width: 9.5rem;
	}
	tbody th strong {
		white-space: nowrap;
	}
	td > strong {
		display: block;
	}
	.muted {
		color: var(--ink3);
		font-weight: 500;
	}
	.gapcell {
		background: var(--warnbg);
	}
	.day {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: var(--s-1) 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.day:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.panel,
	.slot,
	.add {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.panel {
		gap: var(--s-5);
	}
	.panel h3 {
		margin: var(--s-3) 0 0;
		font-size: var(--t-md);
	}
	.slot-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		font-weight: 650;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		padding-left: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf2);
	}
	.chip.gone {
		opacity: 0.5;
	}
	.add {
		align-items: flex-start;
	}
	.phone-more {
		display: none;
	}
	.svc-pick {
		display: contents;
	}
	.gridwrap {
		position: relative;
		min-width: 0;
	}
	.more {
		display: none;
	}
	@media (min-width: 720px) {
		.more {
			position: absolute;
			top: 0;
			right: 0;
			z-index: 4;
			display: inline-flex;
			align-items: center;
			gap: 4px;
			height: 2.5rem;
			padding: 0 var(--s-3) 0 var(--s-4);
			border: 0;
			border-left: 1px solid var(--ln);
			border-bottom: 1px solid var(--ln);
			border-radius: 0 var(--r-lg) 0 var(--r-sm);
			background: var(--sf2);
			color: var(--acc);
			font: inherit;
			font-size: var(--t-sm);
			font-weight: 700;
			cursor: pointer;
		}
		.more:hover {
			background: var(--accbg);
		}
		.more:active {
			transform: scale(0.97);
		}
		.more:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: -3px;
		}
	}
	/* A phone: one row a Sunday (date and how it stands); the jobs are in the panel it opens. */
	@media (max-width: 719px) {
		table,
		tbody,
		tr,
		th {
			display: block;
		}
		thead {
			position: absolute;
			clip-path: inset(50%);
			width: 1px;
			height: 1px;
		}
		td,
		tbody.fewer tr.late {
			display: none;
		}
		tbody {
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
			overflow: clip;
		}
		tbody th {
			padding: var(--s-1) var(--s-4);
		}
		.day {
			width: 100%;
			min-height: 60px;
			justify-content: center;
		}
		.phone-more {
			display: block;
		}
		/* A phone row has no job columns, so there is nothing for the service switch to narrow. */
		.svc-pick {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		tbody tr {
			transition: none;
		}
		.more:active {
			transform: none;
		}
	}
</style>
