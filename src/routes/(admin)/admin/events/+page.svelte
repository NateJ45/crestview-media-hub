<script lang="ts">
	// Events as a list template (DESIGN.md "Events rota"): one row per date off the Sunday grid.
	// Hub events (team, crew filled, Edit, Crew, Archive) sit beside two read-only kinds so the
	// dates are in one place without copying anything: the shoot board's shoots (they open the
	// board) and the Sheet's special services (they open Sundays; their crew is the Sheet's).
	// "Add an event" and "Edit" open one sheet; "Crew" opens another with each role, who is on
	// it and "Put someone in". Nothing is deleted and nobody is emailed.
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import SupervisionCard from '#lib/components/minors/SupervisionCard.svelte';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import CrewLines, { type CrewLine } from '#lib/components/events/CrewLines.svelte';
	import CrewEditor from '#lib/components/events/CrewEditor.svelte';
	import { crewWords, eventTimeWords, isPast } from '#lib/events.js';
	import { spotsWords, timeWords } from '#lib/shoots.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Ev = (typeof data.events)[number];
	type Row =
		| { kind: 'event'; key: string; date: string; start: string; ev: Ev }
		| { kind: 'shoot'; key: string; date: string; start: string; s: (typeof data.shoots)[number] }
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
			...data.shoots
				.filter((s) => !isPast(s, data.today))
				.map((s): Row => ({ kind: 'shoot', key: `s:${s.id}`, date: s.date, start: s.start, s })),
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
	const rows = $derived(groups[view as keyof typeof groups] ?? []);

	const openEvents = $derived(
		data.events.filter((e) => e.status === 'open' && !isPast(e, data.today))
	);
	const short = $derived(
		openEvents.filter((e) => e.roles.some((r) => r.places.length < r.needs)).length
	);
	const status = $derived(
		`${openEvents.length} coming up, ${short} still looking for crew. Nothing here goes to the Sheet or emails anyone.`
	);

	const title = (r: Row) =>
		r.kind === 'event'
			? r.ev.place
				? `${r.ev.title}, ${r.ev.place}`
				: r.ev.title
			: r.kind === 'shoot'
				? r.s.place
					? `${r.s.title}, ${r.s.place}`
					: r.s.title
				: r.sp.note || 'Special service';
	const columns: Column<Row>[] = [
		{
			key: 'when',
			label: 'When',
			type: 'text',
			role: 'secondary',
			value: (r) =>
				r.kind === 'event'
					? `${fmtDay(r.date)}, ${eventTimeWords(r.ev)}`
					: r.kind === 'shoot'
						? `${fmtDay(r.date)}, ${timeWords(r.s)}`
						: fmtDay(r.date)
		},
		{ key: 'title', label: 'Event', type: 'text', role: 'primary', value: title },
		{
			key: 'team',
			label: 'Team',
			type: 'chip',
			role: 'status',
			value: (r) =>
				r.kind === 'event'
					? TEAM_LABELS[r.ev.team]
					: r.kind === 'shoot'
						? 'Shoot board'
						: 'From the Sheet'
		},
		{
			key: 'crew',
			label: 'Crew',
			type: 'text',
			role: 'meta',
			value: (r) =>
				r.kind === 'event'
					? crewWords(r.ev)
					: r.kind === 'shoot'
						? spotsWords({ needs: r.s.needs, claims: Array(r.s.taken) })
						: 'The Sunday jobs'
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
	];

	// ---- add and edit ----
	type Line = CrewLine;
	let editOpen = $state(false);
	let busy = $state(false);
	let id = $state('');
	let team = $state('');
	let evTitle = $state('');
	let date = $state('');
	let start = $state('');
	let endTime = $state('');
	let place = $state('');
	let notes = $state('');
	let lines = $state<Line[]>([]);
	let message = $state<string | null>(null);

	const blank = (): Line => ({ id: '', name: '', needs: '1', job: '' });
	function openNew() {
		id = evTitle = date = start = endTime = place = notes = '';
		team = data.teams[0] ?? '';
		lines = [blank()];
		message = null;
		editOpen = true;
	}
	function openEdit(ev: Ev) {
		id = ev.id;
		team = ev.team;
		evTitle = ev.title;
		date = ev.date;
		start = ev.start;
		endTime = ev.endTime ?? '';
		place = ev.place;
		notes = ev.notes;
		lines = ev.roles.map((r) => ({
			id: r.id,
			name: r.name,
			needs: String(r.needs),
			job: r.jobKey ?? ''
		}));
		if (!lines.length) lines = [blank()];
		message = null;
		editOpen = true;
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

	const crewProblem = $derived(
		form && 'message' in form && 'id' in form && form.id === crewId ? String(form.message) : null
	);
</script>

<SupervisionCard flags={data.supervision} />

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(r) => r.key}
	caption="Events off the Sunday grid"
	searchLabel="Search events"
	searchHint="Title or room"
	searchText={title}
	views={[
		{ value: 'upcoming', label: 'Coming up' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:view
	viewLegend="Which events"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Add an event</Button>
	{/snippet}
	{#snippet actions(r: Row)}
		{#if r.kind === 'event'}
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
			<form
				method="POST"
				action="?/status&id={r.ev.id}&to={r.ev.status === 'archived' ? 'open' : 'archived'}"
				use:enhance
				style="display: inline"
			>
				<Button
					type="submit"
					variant="quiet"
					size="sm"
					aria-label="{r.ev.status === 'archived' ? 'Bring back' : 'Archive'} {r.ev.title}"
				>
					{r.ev.status === 'archived' ? 'Bring back' : 'Archive'}
				</Button>
			</form>
		{:else if r.kind === 'shoot'}
			<Button href="/admin/shoots" variant="quiet" size="sm" aria-label="Open the shoot board">
				Shoot board
			</Button>
		{:else}
			<Button href="/admin/schedule" variant="quiet" size="sm" aria-label="Open Sundays">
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
					: 'Nothing coming up off the Sunday rota'}
			icon="calendar"
		>
			{view === 'archived'
				? 'An archived event waits here until you bring it back.'
				: 'Add an event with the crew it needs. Your team sees it on their Events page and can take a place.'}
		</EmptyState>
	{/snippet}
</ContentList>

<Sheet bind:open={editOpen} title={id ? 'Edit the event' : 'Add an event'}>
	<form
		id="event-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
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
		<Field
			label="What is it?"
			id="ev-title"
			name="title"
			bind:value={evTitle}
			hint="Like: Christmas Eve, or a wedding"
		/>
		<div class="form-row">
			<Field
				label="Team"
				id="ev-team"
				name="team"
				type="select"
				options={teamOptions}
				bind:value={team}
			/>
			<Field label="Day" id="ev-date" name="date" type="date" bind:value={date} />
		</div>
		<div class="form-row">
			<Field label="Starts" id="ev-start" name="start" type="time" bind:value={start} />
			<Field label="Ends" id="ev-end" name="endTime" type="time" optional bind:value={endTime} />
		</div>
		<Field
			label="Room"
			id="ev-place"
			name="place"
			optional
			bind:value={place}
			hint="Like: Sanctuary"
		/>
		<Field
			label="Notes for the crew"
			id="ev-notes"
			name="notes"
			type="textarea"
			optional
			max={2000}
			bind:value={notes}
		/>

		<CrewLines bind:lines />
	</form>
	{#snippet footer()}
		<Button type="submit" form="event-form" disabled={busy}>
			{busy ? 'Saving...' : id ? 'Save changes' : 'Add the event'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (editOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={crewOpen} title={crewEv ? `Crew for ${crewEv.title}` : 'Crew'}>
	{#if crewEv}
		<CrewEditor
			event={crewEv}
			closed={crewEv.status !== 'open' || isPast(crewEv, data.today)}
			picks={data.picks[crewEv.team] ?? []}
			problem={crewProblem}
		/>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (crewOpen = false)}>Close</Button>
	{/snippet}
</Sheet>
