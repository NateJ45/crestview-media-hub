<script lang="ts">
	// The Schedule desk, drawn by the full rota's Edit switch (the leaders' Schedule pages,
	// /admin/schedule and /admin/creative/schedule, answer 308 there since 2026-12-11) and the full rota's
	// Edit switch (/my/schedule?edit=1, a bar of its own). Data from scheduleDesk and the actions from
	// src/lib/server/schedule-desk.ts, posted to the page it is drawn on (`?/slot` and so on).
	// The grid is the product. One row per Sunday, one column per job; each cell
	// shows who is on, plus only the exception: "Confirmed", "<name> can't make it", or a plain
	// "Fill" where nobody is. A name alone means not yet (one legend line in the Toolbar).
	// Clicking a Sunday (the date button is the keyboard route) opens a side panel with that
	// Sunday's six jobs, standby, learning, away and note, so the grid stays on screen. Every
	// save still goes through EditCell and the Sheet's `expected` check. Below 720px each Sunday
	// is a card. From 720px a service switch (Both, then each service, earliest first; ?service=) narrows
	// the grid to one service's jobs, so it fits a 1280 screen unscrolled.
	// One page, two Leaders desks (docs/CREATIVE-SPLIT-PLAN.md step 2): `data.desk` 'av' is the six
	// service jobs with Standby, Learning, Away and the note; 'creative' (/admin/creative/schedule)
	// is Photo and Video only, where an empty one is open and has a Creative rota cover list.
	import { serviceOn } from '#lib/service-words.js';
	import {
		addedServices,
		isFirstService,
		serviceIdOf,
		serviceKeyOf,
		serviceName
	} from '#lib/catalog.js';
	import { onMount, tick, type Snippet } from 'svelte';
	import { deserialize, enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { reloadPage } from '#lib/reload.js';
	import { page } from '$app/state';
	import { NOT_NEEDED, isCreativeSlot, type SlotKey } from '#lib/rota-types.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import { boardSlots, coverage, isExtraSlot } from '#lib/slots.js';
	import { catalog, jobName, placeName } from '#lib/catalog.js';
	import { changedOn, isChanged } from '#lib/date-changes.js';
	import { timeWords } from '#lib/team.js';
	import AddSeat from './AddSeat.svelte';
	import { slotTeam } from '#lib/rota-teams.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { rise, vtName } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		SLOT_TRAINING,
		WARNING_SHORT,
		monthDaysOf,
		monthKey,
		slotWarnings,
		warningWord
	} from '#lib/slot-warnings.js';
	import { fmtDay, rowLabel } from '#lib/admin-format.js';
	import { coversByDate, sundayCover } from '#lib/sunday-cover.js';
	import {
		Badge,
		Button,
		Card,
		DetailPanel,
		EmptyState,
		Field,
		JobCell,
		MoreColumns,
		Segmented,
		StatusChip,
		StatusMark,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import { phoneWidth } from '#lib/phone-width.svelte.js';
	import PhoneToolbar from '#lib/components/ui/PhoneToolbar.svelte';
	import SupervisionCard from '#lib/components/minors/SupervisionCard.svelte';
	import EditCell from '#lib/components/admin/EditCell.svelte';
	import GapCover from '#lib/components/admin/GapCover.svelte';
	import RecordAnswer from '#lib/components/service/RecordAnswer.svelte';
	import ScheduleBoard from './ScheduleBoard.svelte';
	import WhosAway from './WhosAway.svelte';
	import type { ScheduleDeskData } from '#lib/server/schedule-desk.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	type Svc = (typeof data.services)[number];

	let {
		data,
		header,
		layoutParam = 'view'
	}: {
		data: ScheduleDeskData;
		/** The page's own header, given the desk's actions and meta (AdminHeader). Without it the
		 *  desk draws them in a bar of its own. */
		header?: Snippet<[Snippet, Snippet]>;
		/** The search param that holds Grid or Board (the full rota already uses `view`). */
		layoutParam?: string;
	} = $props();
	const now = Date.now();

	const edits = new CellEdits();
	let filter = $state('all');
	const phone = phoneWidth();
	// Grid, board or "Who's away" lives in the URL (?view=board, ?view=away), so the server draws
	// the right one. "Who's away" is the AV desk's: away dates are AV's (flow audit package 5).
	const layout = $derived.by(() => {
		const v = page.url.searchParams.get(layoutParam);
		return v === 'board' ? 'board' : v === 'away' && !creativeDesk ? 'away' : 'grid';
	});
	function setLayout(v: string) {
		const u = new URL(page.url.href);
		if (v === 'board' || v === 'away') u.searchParams.set(layoutParam, v);
		else u.searchParams.delete(layoutParam);
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	let showEarlier = $state(false);

	// The grid box scrolls sideways when the columns do not fit: "More columns" on its head.
	let gridBox = $state<HTMLElement>();
	// A phone shows the next few Sundays, the rest one tap away (the grid has them all).
	const PHONE_ROWS = 4;
	let allOnPhone = $state(false);
	let selId = $state<string | null>(null);
	let panelOpen = $state(false);

	// Each desk shows its own team's seats: the AV desk the service jobs, the Creative desk Photo
	// and Video (when the rota has them), and on either any extra seat a date was given. A stopped
	// job's column shows only while an earlier Sunday that still has it is on screen.
	const creativeDesk = $derived(data.desk === 'creative');
	const slotKeys = $derived<SlotKey[]>([
		...(creativeDesk ? data.creativeSlots : []),
		...boardSlots(
			showEarlier ? [...data.earlier, ...data.services] : data.services,
			// One order for the whole grid: the next Sunday's service times.
			data.services[0]?.date
		).filter((k) => slotTeam(k) === (creativeDesk ? 'creative' : 'av'))
	]);
	/** A date only has the extra seats it was given. */
	const hasSeat = (s: Svc, k: SlotKey) => !isExtraSlot(k) || s.slots[k] !== undefined;
	/** The jobs that count as open when empty: every one this desk shows. */
	const openKeys = $derived<SlotKey[]>(slotKeys);

	// Which service's columns the grid shows. In the URL, so a shared link keeps it.
	// 'both' is every service; anything else is a service's id.
	const svcPick = $derived(
		orderedServiceIds().find((s) => serviceKeyOf(s) === page.url.searchParams.get('service')) ??
			'both'
	);
	function setService(v: string) {
		const u = new URL(page.url.href);
		if (orderedServiceIds().includes(v)) u.searchParams.set('service', serviceKeyOf(v));
		else u.searchParams.delete('service');
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	// Photo and Video are whole-Sunday jobs: the Creative desk has no service switch.
	const gridKeys = $derived<SlotKey[]>(
		svcPick === 'both' || creativeDesk
			? slotKeys
			: // A whole-day seat belongs to both services.
				slotKeys.filter((k) => [svcPick, 'Both services'].includes(SLOT_INFO[k].service as string))
	);
	/** "Traditional Sound", or "Christmas Eve 5:00 pm Sound" on a special service. */
	const placeWords = (s: Svc, k: SlotKey) =>
		`${serviceOn(SLOT_INFO[k].service, s)} ${SLOT_INFO[k].job}`;
	/** The gaps the grid can see: all this desk's jobs, or the picked service's. */
	const gapsShown = (s: Svc) =>
		gridKeys.filter((k) => openKeys.includes(k) && s.slots[k] === '').length;

	// What is worth a second look about a name on a job (slot-warnings.ts: the same rules the
	// cover list uses). Words only, never a block: the Sheet decides what is allowed.
	const monthDays = $derived(monthDaysOf(data.services));
	const warnings = (s: Svc, k: SlotKey, person: string) =>
		slotWarnings({
			person,
			row: s,
			slot: k,
			facts: data.facts[person],
			days: monthDays.get(monthKey(person, s.date))
		});
	const warnWords = (s: Svc, k: SlotKey, person: string) =>
		warnings(s, k, person).map((w) => warningWord(w, s, person, k));
	/** The jobs on a Sunday whose name is worth a second look, counting picks not saved yet. */
	const flaggedKeys = (s: Svc) =>
		slotKeys.filter(
			(k) => warnings(s, k, edits.value(cellKey.slot(s.id, k), s.slots[k] ?? '')).length > 0
		);

	const FREE = 'Trained and free';
	const TEAM = 'Creative team';
	const OTHERS = 'Everyone else';
	// Photo and Video list the Creative team first (the one list, rota-teams.ts creativeTeam), trained
	// and free first; the rest of the Roster waits behind "Show everyone" (flow audit package 6).
	const team = $derived(new Set(data.creativeTeam ?? []));
	let everyone = $state(false);
	/** One name as a choice for a job on a Sunday: its group, and the reason in its label. */
	function nameOption(s: Svc, slot: SlotKey, v: string, label: string) {
		if (v === NOT_NEEDED || !data.facts[v]) return { value: v, label };
		const creative = isCreativeSlot(slot);
		const outside = creative && !team.has(v);
		const rest = creative && !outside ? TEAM : OTHERS;
		const w = warnings(s, slot, v);
		if (w.length)
			return {
				value: v,
				label: `${label}, ${WARNING_SHORT[w[0]]}`,
				group: outside ? OTHERS : rest,
				plain: label
			};
		const trained = data.facts[v].levels[SLOT_TRAINING[slot]] === 'Trained';
		return { value: v, label, group: trained && !outside ? FREE : rest };
	}
	/** The Sheet's list stays the allowed set; trained and free names come first in their group. */
	function slotOptions(s: Svc, slot: SlotKey) {
		// Photo and Video: nobody or a name. There is no "Needed" or "Not needed" for them.
		const creative = isCreativeSlot(slot);
		const list = data.choices.slots?.[slot]?.length
			? data.choices.slots[slot]!
			: creative
				? data.names
				: [NOT_NEEDED, ...data.names];
		const named = list
			.filter((v) => v !== '' && !(creative && v === NOT_NEEDED))
			// Off the Creative team: only with "Show everyone", or when already in the cell.
			.filter(
				(v) => !creative || everyone || !team.size || team.has(v) || v === (s.slots[slot] ?? '')
			)
			.map((v) => nameOption(s, slot, v, creative ? v : shown(v)));
		const rank = (o: { group?: string }) =>
			o.group === FREE ? 1 : o.group === TEAM ? 2 : o.group === OTHERS ? 3 : 0;
		return [
			{ value: '', label: creative ? 'Nobody' : 'Needed' },
			...named.toSorted((a, b) => rank(a) - rank(b))
		];
	}
	const personOptions = $derived([
		{ value: '', label: 'Nobody' },
		...data.names.map((n) => ({ value: n, label: n }))
	]);
	const groupStart = $derived(
		new Set(
			gridKeys.filter(
				(k, i) => i > 0 && SLOT_INFO[k].service !== SLOT_INFO[gridKeys[i - 1]].service
			)
		)
	);

	// Gaps are this desk's jobs: on the Creative desk an empty Photo or Video is open.
	const gapsIn = (s: Svc) => openKeys.filter((k) => s.slots[k] === '').length;
	// Gaps are only ever counted on Sundays still to come.
	const withGaps = $derived(data.services.filter((s) => gapsIn(s) > 0));
	const filterOptions = $derived([
		{ value: 'all', label: `All (${data.services.length})` },
		{ value: 'gaps', label: `With gaps (${withGaps.length})` }
	]);
	const all = $derived(showEarlier ? [...data.earlier, ...data.services] : data.services);
	const shownServices = $derived(filter === 'gaps' ? withGaps : all);
	const sel = $derived(all.find((s) => s.id === selId) ?? null);
	/** What the picked date has of its own, in words ("Camera 2, usually 1"). */
	const ownWords = $derived(
		sel && isChanged(catalog(), sel)
			? changedOn(catalog(), sel).flatMap((d) => {
					const name = serviceName(serviceIdOf(d.type));
					return [
						...d.own.map((x) =>
							x.field === 'time'
								? `${name} starts ${timeWords(x.value)}`
								: `${name} is in ${placeName(x.value) || 'no set place'}`
						),
						...d.jobs.map((j) => `${name} ${jobName(j.job)} ${j.count}, usually ${j.usual}`)
					];
				})
			: []
	);
	/** Jobs the picked date needs more than one of, with how many are filled. */
	const counted = $derived(
		sel
			? coverage(sel.slots, sel.date).filter(
					(c) => c.needed > 1 && slotTeam(`${c.part}:${c.job}:1`) === data.desk
				)
			: []
	);
	// The opened Sunday's choices: they depend on who is away and already on that day.
	const options = $derived<Record<string, ReturnType<typeof slotOptions>>>(
		sel ? Object.fromEntries(slotKeys.map((k) => [k, slotOptions(sel, k)])) : {}
	);
	const openCount = $derived(data.services.reduce((n, s) => n + gapsIn(s), 0));
	const toCheck = $derived(data.services.filter((s) => flaggedKeys(s).length > 0));
	const checkCount = $derived(toCheck.reduce((n, s) => n + flaggedKeys(s).length, 0));
	const selIdx = $derived(shownServices.findIndex((s) => s.id === selId));
	// One anchor (and one shared-element name) per date, on its first service.
	const firstOfDate = $derived(
		new Set(all.filter((s, i) => all.findIndex((x) => x.date === s.date) === i).map((s) => s.id))
	);

	/** The one quiet line under a Sunday's date: how its filled jobs stand. Standby, learning,
	 *  away and the note are in the Sunday's panel, not here. */
	function summary(s: Svc): string {
		// Who said yes, counted as every screen counts it (sunday-cover.ts): the same jobs, the
		// same words as Needs you's top line and This Sunday.
		const c = sundayCover(s.date.slice(0, 10), [s], data.states);
		const out: string[] = [];
		if (s.special) out.push('Special');
		if (c?.filled) out.push(`${c.yes} of ${c.filled} said yes`);
		return out.join(', ');
	}
	/** "Is Sunday covered?" for the first Sunday on the desk, in the one set of words. */
	const nextCover = $derived(coversByDate(data.services, data.states)[0] ?? null);
	/** Open a Sunday's panel, and bring one of its jobs into view when a count sent us there. */
	async function open(id: string, slot?: SlotKey) {
		selId = id;
		panelOpen = true;
		if (!slot) return;
		await tick();
		document.getElementById(`job-${slot}`)?.scrollIntoView({ block: 'center' });
	}
	function openFirstGap() {
		const s = withGaps[0];
		if (s)
			open(
				s.id,
				openKeys.find((k) => s.slots[k] === '')
			);
	}
	function openFirstCheck() {
		const s = toCheck[0];
		if (s) open(s.id, flaggedKeys(s)[0]);
	}

	// Undo after a save (10 seconds): the old name goes back through the same `?/slot` action,
	// with `expected` set to what the save wrote, so a change made meanwhile is refused, never
	// overwritten.
	async function undoSlot(s: Svc, slot: SlotKey, wrote: string, was: string) {
		const body = new FormData();
		body.set('id', s.id);
		body.set('slot', slot);
		body.set('value', was);
		body.set('expected', wrote);
		const res = await fetch('?/slot', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const result = deserialize(await res.text());
		if (result.type !== 'success') {
			const now = result.type === 'failure' ? result.data?.current : undefined;
			throw new Error(
				typeof now === 'string'
					? `Not undone: someone changed it since. It now says "${shown(now)}".`
					: 'That could not be undone. Please try again.'
			);
		}
		const key = cellKey.slot(s.id, slot);
		delete edits.saved[key];
		edits.keep(key, was, wrote);
		await reloadPage();
	}
	function savedSlot(s: Svc, slot: SlotKey, wrote: string, was: string, told: string) {
		if (wrote === was) return;
		const job = `${SLOT_INFO[slot].job}, ${fmtDay(s.date)}`;
		const name = (v: string) => (isCreativeSlot(slot) ? v : shown(v));
		const did = wrote ? `${name(wrote)} is on ${job}` : `${job} is open again`;
		toast.show({
			// Ends with who hears of it, and how: the server's own sentence (told.ts).
			message: told ? `${did}. ${told}` : did,
			duration: 10000,
			undo: () => undoSlot(s, slot, wrote, was)
		});
	}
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

{#snippet actions()}
	{#if withGaps.length}
		<Button data-tour="fill-gap" variant="secondary" icon="calendar" onclick={openFirstGap}>
			Fill the next gap
		</Button>
	{/if}
{/snippet}
{#snippet meta()}
	{#if openCount > 0}
		<Button size="sm" variant="quiet" onclick={openFirstGap}>{openCount} open</Button>
	{/if}
	{#if checkCount > 0}
		<Button size="sm" variant="quiet" icon="info" onclick={openFirstCheck}>
			{checkCount} to check
		</Button>
	{/if}
	{#if edits.unsaved > 0}
		<span in:rise={{ y: 4 }}>
			<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>
		</span>
	{/if}
{/snippet}

{#if header}
	{@render header(actions, meta)}
{:else}
	<!-- The full rota's Edit switch: the desk's own counts and its one action in a quiet bar. -->
	<div class="desk-bar">
		<span class="desk-meta">{@render meta()}</span>
		{@render actions()}
	</div>
{/if}

{#if nextCover}
	<p class="desk-cover">{nextCover.line}</p>
{/if}

<SupervisionCard flags={data.supervision} />

{#if data.services.length === 0}
	<Card>
		<EmptyState title="No Sundays in the rota copy for the next eight weeks" icon="calendar">
			The hub adds a row for every Sunday each Monday, to the end of next year.
		</EmptyState>
	</Card>
{:else}
	<div class="sched">
		<PhoneToolbar
			label="Schedule view"
			sheetTitle="Show"
			active={(filter !== 'all' ? 1 : 0) + (layout !== 'grid' ? 1 : 0) + (showEarlier ? 1 : 0)}
		>
			{#snippet controls()}
				{#if phone.narrow}
					<Segmented
						name="sched-view"
						tour="schedule-view"
						legend="Which Sundays to show"
						bind:value={filter}
						options={filterOptions}
					/>
				{:else}
					<span data-tour="schedule-view">
						<ViewMenu
							label="Show"
							value={filter}
							options={filterOptions}
							onpick={(v) => (filter = v as typeof filter)}
						/>
					</span>
				{/if}
				<Segmented
					name="sched-layout"
					legend="How to show the Schedule"
					value={layout}
					onchange={setLayout}
					options={[
						{ value: 'grid', label: 'Grid' },
						{ value: 'board', label: 'Board' },
						...(creativeDesk ? [] : [{ value: 'away', label: "Who's away" }])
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
			{#snippet extra()}
				{#if layout === 'grid' && !creativeDesk}
					<!-- A phone row has no job columns to narrow (global .phone-hide). -->
					<span class="phone-hide">
						<ViewMenu
							label="Service"
							value={svcPick}
							onpick={setService}
							options={[
								{ value: 'both', label: addedServices().length ? 'All' : 'Both' },
								...orderedServiceIds().map((s) => ({ value: s, label: serviceName(s) }))
							]}
						/>
					</span>
				{/if}
			{/snippet}
		</PhoneToolbar>
		<p class="adm-meta" data-tour="schedule-legend">
			{#if creativeDesk}A pick saves at once, with Undo.{:else}<span class="kbd-only">
					Enter saves, Esc puts it back.
				</span>{/if}
			<StatusMark>Confirmed</StatusMark> means they said "I'll be there"; a name alone is not yet.
		</p>

		{#if shownServices.length === 0}
			<Card>
				<EmptyState title="No gaps in the next eight weeks" icon="calendar">
					Every job has a name. Show all Sundays to change one.
				</EmptyState>
			</Card>
		{:else if layout === 'away'}
			<WhosAway services={all} why={data.awayWhy} />
		{:else if layout === 'board'}
			<ScheduleBoard
				services={shownServices}
				why={data.awayWhy}
				states={data.states}
				today={data.services[0]?.id ?? ''}
				creative={creativeDesk ? data.creativeSlots : []}
				avJobs={!creativeDesk}
				{edits}
				warn={(id, k, person) => {
					const s = all.find((x) => x.id === id);
					return s ? warnWords(s, k, person) : [];
				}}
				onopen={open}
			/>
		{:else}
			<div class="gridwrap">
				<div class="adm-grid" data-tour="schedule-board" bind:this={gridBox}>
					<table>
						<caption class="visually-hidden">
							Schedule, next {data.weeks} weeks{svcPick === 'both'
								? ''
								: `, ${isFirstService(svcPick) ? svcPick : serviceName(svcPick)} service`}
						</caption>
						<thead>
							<tr>
								<th scope="col">Sunday</th>
								{#each gridKeys as k (k)}
									<th scope="col" class:edge={groupStart.has(k)}>
										<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
										<span class="svc">{serviceName(SLOT_INFO[k].service)}</span>
									</th>
								{/each}
							</tr>
						</thead>
						<tbody class:fewer={!allOnPhone}>
							{#each shownServices as s, i (s.id)}
								{@const gaps = gapsShown(s)}
								{@const flagged = flaggedKeys(s).length}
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
											<!-- Two short lines, so eight Sundays fit a window: the day and how its
											     people stand, then what still needs a leader. -->
											<span class="tags">
												<strong
													style:view-transition-name={first ? vtName('week', s.date) : undefined}
												>
													{rowLabel(s, all)}
												</strong>
												{#if isChanged(catalog(), s)}
													<Badge>Changed</Badge>
												{/if}
												{#if gaps > 0}
													<Badge tone="warn">{gaps} needed</Badge>
												{:else}
													<Badge tone="ok">All filled</Badge>
												{/if}
											</span>
											<span class="adm-meta">
												{[summary(s), flagged > 0 ? `${flagged} to check` : '']
													.filter(Boolean)
													.join(', ')}
											</span>
										</button>
									</th>
									{#each gridKeys as k (k)}
										{@const key = cellKey.slot(s.id, k)}
										{@const v = edits.value(key, s.slots[k] ?? '')}
										{@const st = data.states[s.id]?.[k]}
										<td
											class:none={!hasSeat(s, k)}
											data-label={placeWords(s, k)}
											class:edge={groupStart.has(k)}
											class:quiet={v === NOT_NEEDED || (v === '' && !openKeys.includes(k))}
										>
											{#if !hasSeat(s, k)}
												<span class="muted">{NOT_NEEDED}</span>
											{:else if v === ''}
												{#if creativeDesk}
													<span class="adm-fill">Open</span>
												{:else if isCreativeSlot(k)}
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
				<MoreColumns box={gridBox} rail />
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
				{#if ownWords.length}
					<p><Badge>Changed</Badge> <span class="adm-meta">{ownWords.join('. ')}.</span></p>
				{/if}
				{#if counted.length}
					<p class="adm-meta">
						{counted
							.map(
								(c) =>
									`${c.part === 'day' || sel.special ? '' : `${serviceName(serviceIdOf(c.part))} `}${jobName(c.job)} ${c.filled} of ${c.needed}`
							)
							.join(', ')}
					</p>
				{/if}
				{#each slotKeys.filter((k) => hasSeat(sel, k)) as k (k)}
					{@const st = data.states[sel.id]?.[k]}
					{@const gap = data.gaps[`${sel.id}:${k}`]}
					{@const said = data.records?.[`${sel.id}:${k}`]}
					{@const pick = edits.value(cellKey.slot(sel.id, k), sel.slots[k] ?? '')}
					<div class="slot" id="job-{k}" style:scroll-margin-block="var(--s-6)">
						<span class="slot-head">
							<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
							<span class="adm-meta">{serviceOn(SLOT_INFO[k].service, sel)}</span>
							{#if st}<span class="st">
									{#if st.status === 'confirmed'}
										<StatusMark>Confirmed</StatusMark>
									{:else if st.status === 'not-yet'}
										<StatusMark tone="neutral">Not yet</StatusMark>
									{:else}
										<StatusMark tone="bad">{st.who} can't make it</StatusMark>
									{/if}
								</span>{/if}
						</span>
						<EditCell
							{edits}
							key={cellKey.slot(sel.id, k)}
							server={sel.slots[k] ?? ''}
							action="?/slot"
							label="{placeWords(sel, k)}, {day}"
							fields={{ id: sel.id, slot: k }}
							options={options[k].map((o) =>
								// The chosen name reads plainly: its reason is the chip underneath.
								o.value === pick && 'plain' in o && o.plain ? { ...o, label: o.plain } : o
							)}
							needed={!isCreativeSlot(k)}
							shownValue={isCreativeSlot(k) ? (v) => v || 'Nobody' : shown}
							onsaved={(wrote, was, told) => savedSlot(sel, k, wrote, was, told)}
							autosave={creativeDesk}
						/>
						{#if said && st && !unsavedCell(cellKey.slot(sel.id, k), sel.slots[k] ?? '')}
							<RecordAnswer
								fold
								name={said.person.split(/\s+/)[0]}
								answer={st.status === 'confirmed' ? 'yes' : st.status === 'cant' ? 'no' : ''}
								kind="rota"
								fields={{ id: sel.id, slot: k, person: said.person }}
								info={said.record}
								path="/my/schedule/{sel.date}"
							/>
						{/if}
						{#if isCreativeSlot(k) && data.canEdit}
							<Field
								type="checkbox"
								id="everyone-{k}"
								label="Show everyone, not only the Creative team"
								bind:checked={everyone}
							/>
						{/if}
						{#if warnWords(sel, k, pick).length}
							<span class="tags">
								{#each warnWords(sel, k, pick) as word (word)}
									<StatusChip label={word} state="state-check" />
								{/each}
							</span>
						{/if}
						{#if gap && !(sel.slots[k] ?? '') && !edits.kept[cellKey.slot(sel.id, k)]?.value}
							<GapCover
								{gap}
								canEdit={data.canEdit}
								inTurn={data.inTurn}
								showJob={false}
								{now}
								lead
								freeInPicker={options[k].some((o) => 'group' in o && o.group === FREE)}
								onfilled={(person) => edits.keep(cellKey.slot(sel.id, k), person, '')}
							/>
						{/if}
					</div>
				{/each}

				{#if data.canEdit}
					<AddSeat date={sel.id} {day} desk={data.desk} />
				{/if}

				{#if !creativeDesk}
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
									{#if data.awayWhy?.[sel.id]?.[p]}
										<p class="adm-meta">{data.awayWhy[sel.id][p]}</p>
									{/if}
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
				{/if}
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
	/* The one "is Sunday covered?" line (sunday-cover.ts), quiet above the grid. */
	.desk-cover {
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.desk-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
	.desk-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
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
		margin-left: calc(var(--s-1h) + var(--s-3));
		font-weight: var(--w-medium);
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
		min-width: 15rem;
	}
	tbody th strong {
		white-space: nowrap;
	}
	td > strong {
		display: block;
	}
	.muted {
		color: var(--ink3);
		font-weight: var(--w-medium);
	}
	.day {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		min-height: var(--tap);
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
		align-items: center;
		gap: var(--s-1) var(--s-2);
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
		font-weight: var(--w-semi);
	}
	.st {
		margin-left: auto;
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
	.gridwrap {
		position: relative;
		min-width: 0;
	}
	/* A phone: one row a Sunday (date and how it stands); the jobs are in the panel it opens. */
	@media (max-width: 719.98px) {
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
	}
	@media (prefers-reduced-motion: reduce) {
		tbody tr {
			transition: none;
		}
	}
</style>
