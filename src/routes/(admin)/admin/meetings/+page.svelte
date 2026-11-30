<script lang="ts">
	// Meetings on the list template: Coming up, Past or Archived, one row each (day and times,
	// place, who it is for, answers) opening its editor. "New meeting" asks for a title.
	import { enhance } from '$app/forms';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import { fmtDay } from '../format.js';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let title = $state('');
	let starting = $state(false);
	let startOpen = $state(false);
	$effect(() => {
		if (form?.message) startOpen = true;
	});

	const stateWords = {
		live: { label: 'Live', tone: 'ok' },
		changes: { label: 'Unpublished changes', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		archived: { label: 'Archived', tone: 'neutral' }
	} as const;

	type Row = (typeof data.upcoming)[number];
	let view = $state('upcoming');
	const rows = $derived(
		view === 'archived' ? data.archived : view === 'past' ? data.past : data.upcoming
	);
	const columns: Column<Row>[] = [
		{
			key: 'when',
			label: 'When',
			value: (m) => (m.date ? `${fmtDay(m.date)}, ${m.times}` : 'No day yet')
		},
		{
			key: 'title',
			label: 'Meeting',
			role: 'primary',
			value: (m) => (m.place ? `${m.title}, ${m.place}` : m.title)
		},
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (m) => stateWords[m.state].label,
			tone: (m) => stateWords[m.state].tone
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
		}
	];
	const status = $derived(
		`${data.upcoming.length} coming up. Published meetings show in For you. Nothing is emailed.`
	);
</script>

{#snippet cell(m: (typeof rows)[number])}
	{#if m.yes.length || m.no.length}
		{#if m.yes.length}
			<MarkedNames
				lead="Coming:"
				join=","
				under18={data.under18}
				people={m.yes.map((name) => ({ name }))}
			/>
		{/if}
		{#if m.no.length}
			<MarkedNames
				lead="Can't:"
				join=","
				under18={data.under18}
				people={m.no.map((name) => ({ name }))}
			/>
		{/if}
	{:else}
		None yet
	{/if}
{/snippet}

<ContentList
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
		{ value: 'upcoming', label: 'Coming up' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:view
	viewLegend="Which meetings"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => (startOpen = true)}>New meeting</Button>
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
		action="?/start"
		use:enhance={() => {
			starting = true;
			return async ({ update }) => {
				await update({ reset: false });
				starting = false;
			};
		}}
	>
		<Field
			label="What is it?"
			id="meeting-title"
			name="title"
			bind:value={title}
			hint="A short title, like: Camera practice"
			error={form?.message ?? null}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="meeting-start" disabled={starting}>
			{starting ? 'Starting...' : 'Start'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (startOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>
