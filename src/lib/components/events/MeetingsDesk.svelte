<script lang="ts">
	// The leaders' Meetings view of /my/events (it was the page /admin/meetings; the editor at
	// /admin/meetings/<slug> stays). Props: `desk`, the meetings data (`meetingsDesk`, meetings.edit
	// only). Meetings on the list template: Coming up, Past or Archived, one row each (day and times,
	// place, who it is for, answers) opening its editor. A row leads with a large day number and
	// the weekday and month, then a grey time and the title (the same row on a phone). "New meeting" asks for a title.
	import { enhance } from '$app/forms';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import RowArchive from '#lib/components/content/RowArchive.svelte';
	import { fmtDay } from '#lib/admin-format.js';
	import { CONTENT_STATE } from '#lib/semantics.js';
	import MeetingCell from '#lib/components/admin/MeetingCell.svelte';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';
	import type { MeetingsDesk } from '#lib/server/meetings-route.js';

	let { desk }: { desk: MeetingsDesk } = $props();
	let title = $state('');
	let starting = $state(false);
	let startOpen = $state(false);
	/** What the server said about the title (a failed start), shown under the field. */
	let startMessage = $state<string | null>(null);

	const stateWords = {
		live: { label: 'Live' },
		changes: { label: 'Unpublished changes' },
		draft: { label: 'Draft, not live yet' },
		archived: { label: 'Archived' }
	} as const;

	type Row = (typeof desk.upcoming)[number];
	let view = $state('upcoming');
	const rows = $derived(
		view === 'archived' ? desk.archived : view === 'past' ? desk.past : desk.upcoming
	);
	// The day block of a row: "3", "Wed Dec" (UTC, so the date never slides a day).
	const dayNo = new Intl.DateTimeFormat('en-US', { day: 'numeric', timeZone: 'UTC' });
	const weekMonth = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		timeZone: 'UTC'
	});
	const dayParts = (iso: string) => {
		const at = new Date(`${iso}T00:00:00Z`);
		return { no: dayNo.format(at), words: weekMonth.format(at).replace(',', '') };
	};
	const columns: Column<Row>[] = [
		{
			key: 'title',
			label: 'Meeting',
			role: 'primary',
			type: 'custom',
			// Plain words for search, the row's accessible name and the sort.
			value: (m) =>
				[m.date ? fmtDay(m.date) : '', m.times, m.title, m.place].filter(Boolean).join(', ')
		},
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (m) => stateWords[m.state].label,
			state: (m) => CONTENT_STATE[m.state]
		},
		{ key: 'audience', label: 'Who it is for' },
		{
			key: 'answers',
			label: 'Answers',
			type: 'custom',
			value: (m) =>
				m.yes.length || m.no.length
					? [
							m.yes.length ? `Coming: ${m.yes.join(', ')}` : '',
							m.no.length ? `Can't: ${m.no.join(', ')}` : ''
						]
							.filter(Boolean)
							.join('. ')
					: 'None yet'
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
	];
	const status = $derived(`${desk.upcoming.length} coming up. Nothing is emailed.`);
</script>

{#snippet cell(m: (typeof rows)[number], col: Column<(typeof rows)[number]>)}
	{#if col.key === 'title'}
		<MeetingCell
			day={m.date ? dayParts(m.date) : null}
			when={m.times || !m.date
				? `${m.date ? m.times : 'No day yet'}${m.place ? `, ${m.place}` : ''}`
				: (m.place ?? '')}
			title={m.title}
		/>
	{:else if m.yes.length || m.no.length}
		{#if m.yes.length}
			<MarkedNames
				lead="Coming:"
				join=","
				under18={desk.under18}
				people={m.yes.map((name) => ({ name }))}
			/>
		{/if}
		{#if m.no.length}
			<MarkedNames
				lead="Can't:"
				join=","
				under18={desk.under18}
				people={m.no.map((name) => ({ name }))}
			/>
		{/if}
	{:else}
		None yet
	{/if}
{/snippet}

<ContentList
	embedded
	{status}
	{rows}
	{columns}
	rowKey={(m) => m.slug}
	caption="Meetings and rehearsals"
	href={(m) => `/admin/meetings/${m.slug}`}
	searchLabel="Search meetings"
	searchHint="Title or place"
	searchText={(m) => `${m.title} ${m.place}`}
	{cell}
	views={[
		{ value: 'upcoming', label: 'Coming up', count: desk.upcoming.length },
		{ value: 'past', label: 'Past', count: desk.past.length },
		{ value: 'archived', label: 'Archived', count: desk.archived.length }
	]}
	bind:view
	viewLegend="Which meetings"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New meeting</Button>
	{/snippet}
	{#snippet actions(m)}
		<RowArchive
			base="/admin/meetings"
			slug={m.slug}
			title={m.title}
			archived={view === 'archived'}
		/>
	{/snippet}
	{#snippet empty()}
		<EmptyState
			title={view === 'archived'
				? 'Nothing is archived'
				: view === 'past'
					? 'No past meetings'
					: 'No meetings coming up'}
			icon="calendar"
		>
			{view === 'archived'
				? 'An archived meeting waits here until you bring it back.'
				: 'Post one with New meeting. It stays a draft until you publish it.'}
		</EmptyState>
	{/snippet}
</ContentList>

<Sheet bind:open={startOpen} title="New meeting">
	<form
		id="meeting-start"
		method="POST"
		action="?/startMeeting"
		use:enhance={() => {
			starting = true;
			startMessage = null;
			return async ({ update, result }) => {
				if (result.type === 'failure')
					startMessage = String((result.data as { message?: string })?.message ?? '');
				await update({ reset: false });
				starting = false;
			};
		}}
	>
		<Field
			label="What is it?"
			id="meeting-title"
			data-autofocus
			name="title"
			bind:value={title}
			hint="A short title, like: Camera practice"
			error={startMessage}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="meeting-start" disabled={starting}>
			{starting ? 'Starting...' : 'Start'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (startOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>
