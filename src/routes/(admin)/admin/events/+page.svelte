<script lang="ts">
	import { SCHEDULE_DESK } from '#lib/schedule-link.js';
	import Quiet from '#lib/components/admin/Quiet.svelte';
	// Events as a list template (DESIGN.md "Events rota"): one row per date off the Sunday grid.
	// Hub events (team, crew filled, Edit, Crew, Archive) sit beside two read-only kinds so the
	// dates are in one place without copying anything: the shoot board's shoots (they open the
	// board) and the special services (they open Sundays; their crew is the AV rota's).
	// A draft is "not shown to the team yet" (neutral Draft chip, Publish button). A row the viewer
	// may not change says "View only". "Copy this event" asks for a new day and saves a draft.
	// "Add an event" and "Edit" open one sheet; "Crew" opens another with each role, who is on
	// it and "Put someone in". Crew, Publish and Archive save on the press with a toast and Undo
	// (`events-crew-client.ts`); a row also carries a picker for its first open roles. Nothing is
	// deleted and nobody is emailed.
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import SupervisionCard from '#lib/components/minors/SupervisionCard.svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		ListRow,
		Menu,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import { putIn, publish, setArchived } from '#lib/events-crew-client.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import CrewLines, { crewLine, type CrewLine } from '#lib/components/events/CrewLines.svelte';
	import CrewEditor from '#lib/components/events/CrewEditor.svelte';
	import {
		ALL_DAY,
		DURATION_CHIPS,
		crewWords,
		endAfter,
		roleTeam,
		eventRoleDrafts,
		eventTimeWords,
		isPast,
		placesOpen,
		timeField,
		typeRoles
	} from '#lib/events.js';
	import { activePlaces, catalog, serviceIdOf, valueOn } from '#lib/catalog.js';
	import { serviceTime } from '#lib/team.js';
	import { expand } from '#lib/motion.js';
	import { spotsWords, timeWords } from '#lib/shoots.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Ev = (typeof data.events)[number];
	type Row =
		| { kind: 'event'; key: string; date: string; start: string; ev: Ev }
		| {
				kind: 'special';
				key: string;
				date: string;
				start: string;
				sp: (typeof data.specials)[number];
		  };

	let view = $state('upcoming');
	const byDate = (a: Row, b: Row) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start);
	const evRow = (ev: Ev): Row => ({
		kind: 'event',
		key: `e:${ev.id}`,
		date: ev.date,
		start: ev.start,
		ev
	});
	const groups = $derived({
		upcoming: [
			...data.events.filter((e) => e.status === 'open' && !isPast(e, data.today)).map(evRow),
			...data.specials.map((sp): Row => ({
				kind: 'special',
				key: `p:${sp.id}`,
				date: sp.date,
				start: '',
				sp
			}))
		].sort(byDate),
		past: data.events
			.filter((e) => e.status === 'open' && isPast(e, data.today))
			.map(evRow)
			.sort((a, b) => byDate(b, a)),
		archived: data.events.filter((e) => e.status === 'archived').map(evRow)
	});
	// The shoot board's shoots sit under their own heading below the table (read only, they open
	// the board), never mixed into the events' rows or counted as events.
	const shootRows = $derived(data.shoots.filter((s) => !isPast(s, data.today)));
	const rows = $derived(groups[view as keyof typeof groups] ?? []);

	const openEvents = $derived(
		data.events.filter((e) => e.status === 'open' && !e.draft && !isPast(e, data.today))
	);
	const drafts = $derived(
		data.events.filter((e) => e.status === 'open' && e.draft && !isPast(e, data.today)).length
	);
	const short = $derived(
		openEvents.filter((e) => e.roles.some((r) => r.places.length < r.needs)).length
	);
	const status = $derived(
		`${openEvents.length ? `${openEvents.length} coming up, ${short} still looking for crew` : data.specials.length ? 'Only special services coming up' : 'No events coming up'}${drafts ? `, ${drafts} not shown to the team yet` : ''}. Nothing here emails anyone.`
	);

	const title = (r: Row) =>
		r.kind === 'event'
			? r.ev.place
				? `${r.ev.title}, ${r.ev.place}`
				: r.ev.title
			: r.sp.note || 'Special service';
	const columns: Column<Row>[] = [
		{
			key: 'when',
			label: 'When',
			type: 'text',
			role: 'secondary',
			value: (r) =>
				r.kind === 'event' ? `${fmtDay(r.date)}, ${eventTimeWords(r.ev)}` : fmtDay(r.date)
		},
		{ key: 'title', label: 'Event', type: 'text', role: 'primary', value: title },
		{
			key: 'team',
			label: 'Team',
			type: 'text',
			role: 'meta',
			value: (r) => (r.kind === 'event' ? r.ev.teamWords : 'Special service')
		},
		{
			key: 'crew',
			label: 'Crew',
			type: 'custom',
			role: 'status',
			value: (r) =>
				r.kind === 'event' ? (r.ev.draft ? 'Draft' : crewWords(r.ev)) : 'The Sunday jobs'
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
	];

	// ---- in-row crew pickers: the same `?/assign` the Crew sheet uses, saved on the pick ----
	const ROW_PICKERS = 2;
	const openRoles = (ev: Ev) =>
		ev.roles
			.filter((r) => r.mine && r.places.length < r.needs && choices(r).length)
			.slice(0, ROW_PICKERS);
	const choices = (role: Ev['roles'][number]) =>
		(data.picks[role.team] ?? []).filter((p) => !role.places.some((x) => x.label === p.label));
	function pickOne(ev: Ev, role: Ev['roles'][number], key: string) {
		const who = (data.picks[role.team] ?? []).find((p) => p.value === key)?.label ?? 'They';
		void putIn(ev.id, role.id, key, who, role.name);
	}

	// ---- add and edit ----
	let editOpen = $state(false);
	let busy = $state(false);
	let id = $state('');
	let team = $state('');
	let evTitle = $state('');
	let date = $state('');
	let start = $state('');
	let endTime = $state('');
	// The saved place's id, 'other' (typed once, in `place`) or '' for none yet.
	let placeId = $state('');
	let place = $state('');
	let notes = $state('');
	let lines = $state<CrewLine[]>([]);
	// Another team's event: this leader changes the shared parts and their own team's jobs.
	let owner = $state(true);
	/** The other teams' roles on it, shown and left as they are. */
	let others = $state<{ name: string; needs: number; team: string }[]>([]);
	const mayAdd = (job: string | null) => data.teams.includes(roleTeam(team as TeamId, job));
	// "Start from": '' blank, `type:<key>` a service, `event:<id>` an event already on the list.
	let startFrom = $state('');
	let message = $state<string | null>(null);
	// The open event is a draft (Publish is the primary); a new one starts as neither.
	let isDraft = $state(false);
	// Something was typed since the sheet opened: closing it asks first.
	let touched = $state(false);

	/** The saved place behind an event: its id, one of the same name, else typed words. */
	function placeOf(ev: { placeId: string; place: string }) {
		if (ev.placeId) return { id: ev.placeId, words: '' };
		if (!ev.place) return { id: '', words: '' };
		const same = activePlaces().find((p) => p.name.toLowerCase() === ev.place.toLowerCase());
		return same ? { id: same.id, words: '' } : { id: 'other', words: ev.place };
	}
	const placeOptions = $derived([
		{ value: '', label: 'No place yet' },
		...catalog()
			.places.filter((p) => !p.retired || p.id === placeId)
			.map((p) => ({ value: p.id, label: p.name })),
		{ value: 'other', label: 'Somewhere else' }
	]);

	function blankEvent() {
		evTitle = start = endTime = placeId = place = notes = '';
		lines = [];
		others = [];
		owner = true;
	}
	function openNew() {
		id = date = startFrom = '';
		blankEvent();
		team = data.teams[0] ?? '';
		message = null;
		isDraft = false;
		touched = false;
		editOpen = true;
	}
	function openEdit(ev: Ev) {
		id = ev.id;
		team = ev.team;
		evTitle = ev.title;
		date = ev.date;
		start = ev.start;
		endTime = ev.endTime ?? '';
		({ id: placeId, words: place } = placeOf(ev));
		notes = ev.notes;
		owner = ev.owner;
		others = ev.roles
			.filter((r) => !r.mine)
			.map((r) => ({ name: r.name, needs: r.needs, team: TEAM_LABELS[r.team] }));
		lines = ev.roles
			.filter((r) => r.mine)
			.map((r) =>
				crewLine({
					id: r.id,
					name: r.name,
					needs: r.needs,
					job: r.jobKey ?? '',
					on: r.places.length
				})
			);
		message = null;
		isDraft = ev.draft;
		touched = false;
		editOpen = true;
	}

	// ---- start from a service or an earlier event: jobs and counts, never people ----
	const startOptions = $derived([
		{ value: '', label: 'A blank event' },
		...catalog()
			.types.filter((t) => !t.retired)
			.map((t) => ({ value: `type:${t.key}`, label: t.name, group: 'A service' })),
		...data.events
			.filter((e) => e.status === 'open')
			.toSorted((a, b) => b.date.localeCompare(a.date))
			.slice(0, 40)
			.map((e) => ({
				value: `event:${e.id}`,
				label: `${e.title}, ${fmtDay(e.date)}`,
				group: 'An event'
			}))
	]);
	// What a service filled in, so a change of day can fill it again while it is untouched.
	let filled = '';
	const asFilled = () =>
		JSON.stringify([start, placeId, lines.map((l) => [l.name, l.needs, l.job])]);
	/** A service's time, place and jobs as they stand on `day` (no day yet: today's). */
	function fillFrom(key: string, day: string) {
		const type = catalog().types.find((t) => t.key === key);
		if (!type) return;
		const on = day || data.today;
		placeId = valueOn(catalog(), type.key, 'place', on) ?? type.placeId;
		start = timeField(serviceTime(data.setup, serviceIdOf(type.key), on));
		lines = typeRoles(catalog(), type.key, on)
			.filter((r) => mayAdd(r.jobKey))
			.map((r) => crewLine({ name: r.name, needs: r.needs, job: r.jobKey ?? '' }));
		filled = asFilled();
	}
	function pickDay(day: string) {
		const [kind, key] = startFrom.split(':');
		const untouched = !id && kind === 'type' && asFilled() === filled;
		date = day;
		if (untouched) fillFrom(key, day);
	}
	function pickStart(value: string) {
		startFrom = value;
		const [kind, key] = value.split(':');
		const from = kind === 'event' ? data.events.find((e) => e.id === key) : undefined;
		blankEvent();
		if (kind === 'type') {
			// A service's jobs are the AV Team's, so theirs when this person may add for them.
			if (data.teams.includes('av')) team = 'av';
			fillFrom(key, date);
		} else if (from) {
			// Another team's event is copied into one of this person's own teams.
			team = from.owner ? from.team : (data.teams[0] ?? '');
			evTitle = from.title;
			start = from.start;
			endTime = from.endTime ?? '';
			({ id: placeId, words: place } = placeOf(from));
			notes = from.notes;
			lines = eventRoleDrafts(catalog(), from.roles)
				.filter((r) => mayAdd(r.jobKey))
				.map((r) => crewLine({ name: r.name, needs: r.needs, job: r.jobKey ?? '' }));
		}
	}

	// ---- the end time shortcuts ----
	function endIn(minutes: number) {
		const e = endAfter(start, minutes);
		if (e) {
			endTime = e;
			touched = true;
		}
	}
	function allDay() {
		start = ALL_DAY.start;
		endTime = ALL_DAY.end;
		touched = true;
	}

	// ---- copy ----
	let copyOpen = $state(false);
	let copyFrom = $state<Ev | null>(null);
	let copyDate = $state('');
	let copyMessage = $state<string | null>(null);
	function openCopy(ev: Ev) {
		copyFrom = ev;
		copyDate = '';
		copyMessage = null;
		copyOpen = true;
	}

	const teamOptions = $derived(data.teams.map((t) => ({ value: t, label: TEAM_LABELS[t] })));

	// ---- crew ----
	let crewOpen = $state(false);
	let crewId = $state<string | null>(null);
	const crewEv = $derived(data.events.find((e) => e.id === crewId) ?? null);
	function openCrew(ev: Ev) {
		crewId = ev.id;
		crewOpen = true;
	}
	// A link from Needs you, For you or a supervision prompt opens the crew with ?crew=<id>.
	afterNavigate(() => {
		const want = page.url.searchParams.get('crew');
		const ev = want ? data.events.find((e) => e.id === want) : undefined;
		if (ev) openCrew(ev);
	});
</script>

<SupervisionCard flags={data.supervision} />

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(r) => r.key}
	caption="Events off the Sunday grid"
	rowmenu={(r) =>
		r.kind === 'event' &&
		r.ev.canManage && [
			[
				{ label: 'Crew', icon: 'user', onselect: () => openCrew(r.ev) },
				{ label: 'Edit', icon: 'edit', onselect: () => openEdit(r.ev) },
				...(r.ev.owner
					? [{ label: 'Copy this event', icon: 'copy' as const, onselect: () => openCopy(r.ev) }]
					: [])
			]
		]}
	searchLabel="Search events"
	searchHint="Title or room"
	searchText={title}
	views={[
		{ value: 'upcoming', label: 'Coming up', count: groups.upcoming.length },
		{ value: 'past', label: 'Past', count: groups.past.length },
		{ value: 'archived', label: 'Archived', count: groups.archived.length }
	]}
	bind:view
	viewLegend="Which events"
>
	{#snippet cell(r: Row)}
		{#if r.kind === 'event' && r.ev.draft}
			<StatusChip state="state-draft" />
		{:else if r.kind === 'event'}
			<StatusChip
				label={r.ev.roles.length ? crewWords(r.ev) : 'Needs crew'}
				tone={r.ev.roles.length && placesOpen(r.ev) === 0 ? 'ok' : 'neutral'}
			/>
			{#if r.ev.canManage && r.ev.status === 'open' && !isPast(r.ev, data.today)}
				{#each openRoles(r.ev) as role (role.id)}
					{#key role.places.length}
						<RowSelect
							value=""
							label="Put someone on {role.name} for {r.ev.title}"
							options={[{ value: '', label: `${role.name}: add someone` }, ...choices(role)]}
							onpick={(v) => v && pickOne(r.ev, role, v)}
						/>
					{/key}
				{/each}
			{/if}
		{:else}
			<StatusChip label="The Sunday jobs" />
		{/if}
	{/snippet}
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Add an event</Button>
	{/snippet}
	{#snippet actions(r: Row)}
		{#if r.kind === 'event' && !r.ev.canManage}
			<Quiet kind="inline">View only</Quiet>
		{:else if r.kind === 'event'}
			{#if r.ev.owner && r.ev.draft && r.ev.status === 'open'}
				<Button
					type="button"
					variant="secondary"
					size="sm"
					aria-label="Publish {r.ev.title}"
					onclick={() => publish(r.ev.id, r.ev.title)}
				>
					Publish
				</Button>
			{/if}
			<Button
				type="button"
				variant="secondary"
				size="sm"
				aria-label="Crew for {r.ev.title}"
				onclick={() => openCrew(r.ev)}
			>
				Crew
			</Button>
			<Button
				type="button"
				variant="quiet"
				size="sm"
				aria-label="Edit {r.ev.title}"
				onclick={() => openEdit(r.ev)}
			>
				Edit
			</Button>
			{#if r.ev.owner}
				<Button
					type="button"
					variant="quiet"
					size="sm"
					aria-label="{r.ev.status === 'archived' ? 'Bring back' : 'Archive'} {r.ev.title}"
					onclick={() => setArchived(r.ev.id, r.ev.title, r.ev.status !== 'archived')}
				>
					{r.ev.status === 'archived' ? 'Bring back' : 'Archive'}
				</Button>
				<Menu label="More" items={[{ label: 'Copy this event', onselect: () => openCopy(r.ev) }]} />
			{/if}
		{:else}
			<Button href={SCHEDULE_DESK} variant="quiet" size="sm" aria-label="Open Sundays">
				Sundays
			</Button>
		{/if}
	{/snippet}
	{#snippet empty()}
		<EmptyState
			title={view === 'archived'
				? 'Nothing is archived'
				: view === 'past'
					? 'No past events yet'
					: 'No events coming up'}
			icon="calendar"
		>
			{view === 'archived'
				? 'An archived event waits here until you bring it back.'
				: 'Add an event with the crew it needs. Your team sees it on their Events page and can take a place.'}
		</EmptyState>
	{/snippet}
	{#snippet after()}
		{#if view === 'upcoming' && shootRows.length}
			<Card title="On the shoot board" pad="flush">
				<ul class="ui-list">
					{#each shootRows as s (s.id)}
						<ListRow
							title={s.place ? `${s.title}, ${s.place}` : s.title}
							meta={`${fmtDay(s.date)}, ${timeWords(s)}`}
							href="/admin/shoots"
						>
							{#snippet trailing()}
								<StatusChip label={spotsWords({ needs: s.needs, claims: Array(s.taken) })} />
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			</Card>
		{/if}
	{/snippet}
</ContentList>

<Sheet bind:open={editOpen} dirty={touched} title={id ? 'Edit the event' : 'Add an event'}>
	<form
		id="event-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		oninput={() => (touched = true)}
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') editOpen = false;
				else if (result.type === 'failure')
					message = String((result.data as { message?: string })?.message ?? '');
				busy = false;
			};
		}}
	>
		{#if message}<Notice bad>{message}</Notice>{/if}
		{#if !id}
			<Field
				label="Start from"
				id="ev-from"
				type="select"
				options={startOptions}
				bind:value={() => startFrom, pickStart}
				hint="Copies the jobs and how many of each. Nobody is put on."
			/>
		{/if}
		<Field
			label="What is it?"
			id="ev-title"
			name="title"
			bind:value={evTitle}
			hint="Like: Christmas Eve, or a wedding"
		/>
		<div class="form-row">
			{#if owner}
				<Field
					label="Team"
					id="ev-team"
					name="team"
					type="select"
					options={teamOptions}
					bind:value={team}
				/>
			{:else}
				<Hidden fields={{ team }} />
			{/if}
			<Field label="Day" id="ev-date" name="date" type="date" bind:value={() => date, pickDay} />
		</div>
		<div class="form-row">
			<Field label="Starts" id="ev-start" name="start" type="time" bind:value={start} />
			<Field label="Ends" id="ev-end" name="endTime" type="time" optional bind:value={endTime} />
		</div>
		<Quiet kind="row" label="How long it runs">
			{#each DURATION_CHIPS as c (c.label)}
				<Button
					type="button"
					variant="secondary"
					size="sm"
					disabled={!endAfter(start, c.minutes)}
					onclick={() => endIn(c.minutes)}
				>
					{c.label}
				</Button>
			{/each}
			<Button type="button" variant="secondary" size="sm" onclick={allDay}>All day</Button>
		</Quiet>
		<Field
			label="Place"
			id="ev-place-id"
			name="placeId"
			type="select"
			options={placeOptions}
			bind:value={placeId}
		/>
		{#if placeId === 'other'}
			<div transition:expand>
				<Field label="Where" id="ev-place" name="place" maxlength={120} bind:value={place} />
			</div>
		{/if}
		<Field
			label="Notes for the crew"
			id="ev-notes"
			name="notes"
			type="textarea"
			optional
			max={2000}
			bind:value={notes}
		/>

		<CrewLines bind:lines {team} teams={data.teams} onchange={() => (touched = true)} />
		{#if others.length}
			<Quiet>
				Also on it, for their own leaders to change:
				{others.map((o) => `${o.needs} ${o.name} (${o.team})`).join(', ')}.
			</Quiet>
		{/if}
	</form>
	{#snippet footer()}
		<Button type="button" variant="quiet" onclick={() => (editOpen = false)}>Cancel</Button>
		{#if !id || (isDraft && owner)}
			<Button
				type="submit"
				form="event-form"
				name="intent"
				value="draft"
				variant="secondary"
				disabled={busy}
			>
				Save draft
			</Button>
		{/if}
		<Button type="submit" form="event-form" name="intent" value="publish" disabled={busy}>
			{busy
				? 'Saving...'
				: id && (!isDraft || !owner)
					? 'Save changes'
					: id
						? 'Publish'
						: 'Add the event'}
		</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={copyOpen} title={copyFrom ? `Copy ${copyFrom.title}` : 'Copy this event'}>
	{#if copyFrom}
		<form
			id="copy-form"
			method="POST"
			action="?/copy&id={copyFrom.id}"
			class="stack"
			use:enhance={() => {
				busy = true;
				return async ({ update, result }) => {
					await update({ reset: false });
					if (result.type === 'success') copyOpen = false;
					else if (result.type === 'failure')
						copyMessage = String((result.data as { message?: string })?.message ?? '');
					busy = false;
				};
			}}
		>
			{#if copyMessage}<Notice bad>{copyMessage}</Notice>{/if}
			<Quiet>
				The copy keeps the roles and how many each needs. Nobody is on it yet, and it starts as a
				draft the team cannot see until you publish it.
			</Quiet>
			<Field label="New day" id="copy-date" name="date" type="date" bind:value={copyDate} />
		</form>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="quiet" onclick={() => (copyOpen = false)}>Cancel</Button>
		<Button type="submit" form="copy-form" disabled={busy}>
			{busy ? 'Copying...' : 'Make the copy'}
		</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={crewOpen} title={crewEv ? `Crew for ${crewEv.title}` : 'Crew'}>
	{#if crewEv}
		<CrewEditor
			event={crewEv}
			closed={crewEv.status !== 'open' || isPast(crewEv, data.today)}
			picks={data.picks}
		/>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (crewOpen = false)}>Close</Button>
	{/snippet}
</Sheet>
