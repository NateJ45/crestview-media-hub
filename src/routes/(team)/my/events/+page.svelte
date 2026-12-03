<script lang="ts">
	// Events: the things off the Sunday grid for the teams you are on. Upcoming, Mine and Past
	// are view tabs (never columns). Each row is the day heading, the event, its team as a word,
	// and the places open; "Details" opens a sheet with the time, the room, the notes and each
	// role with who has it (first names) and "I'll do this" or "Give it back". Calm states: a
	// full event is "Full", a role for someone trained says so, never red. Nothing emails anyone.
	import {
		Badge,
		Button,
		EmptyState,
		ListRow,
		PageHeader,
		Sheet,
		Tabs
	} from '#lib/components/ui/index.js';
	import { eventTimeWords, isClosed, openWords, placesOpen } from '#lib/events.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import DayGroups from '#lib/components/team/DayGroups.svelte';
	import EventDetail from '#lib/components/events/EventDetail.svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = (typeof data.upcoming)[number];
	const shown = $derived(data[data.tab] as Row[]);
	const everything = $derived([...data.upcoming, ...data.mine, ...data.past]);
	const tabs = $derived([
		{ href: '/my/events', label: `Upcoming ${data.upcoming.length}`, sem: 'next-sundays' },
		{ href: '/my/events?tab=mine', label: `Mine ${data.mine.length}`, sem: 'details' },
		{ href: '/my/events?tab=past', label: `Past ${data.past.length}`, sem: 'logs' }
	]);
	const currentHref = $derived(
		data.tab === 'upcoming' ? '/my/events' : `/my/events?tab=${data.tab}`
	);

	let selectedId = $state<string | null>(null);
	let open = $state(false);
	const selected = $derived(everything.find((e) => e.id === selectedId) ?? null);

	// A link from My Sundays or the calendar opens the event with ?open=<id>.
	afterNavigate(() => {
		const id = page.url.searchParams.get('open');
		const row = id ? everything.find((e) => e.id === id) : undefined;
		if (row) show(row);
	});

	function show(e: Row) {
		selectedId = e.id;
		open = true;
	}

	const myRoles = (e: Row) => e.roles.filter((r) => r.places.some((p) => p.mine));
	const problem = $derived(
		form && 'message' in form && form.id === selectedId ? String(form.message) : null
	);
</script>

<svelte:head><title>Events · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Events"
		lede="Services and events off the Sunday rota for the teams you are on. Take an open place, or give yours back."
	>
		{#snippet actions()}
			{#if data.canManage}
				<Button href="/admin/events" variant="secondary" icon="edit">Add an event</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<Tabs items={tabs} current={currentHref} label="Event views" />

	{#if shown.length}
		<DayGroups items={shown} today={data.today} label="Events, by day">
			{#snippet row(e)}
				{@const mine = myRoles(e)}
				{@const closed = isClosed(e, data.today)}
				<ListRow title={e.title} meta={`${eventTimeWords(e)}${e.place ? `. ${e.place}` : ''}`}>
					{#snippet status()}
						<Badge>{TEAM_LABELS[e.team]}</Badge>
						{#if mine.length}
							<Badge tone="info">You: {mine.map((r) => r.name).join(', ')}</Badge>
						{:else if closed}
							<Badge>Over</Badge>
						{:else}
							<Badge>{openWords(e)}</Badge>
						{/if}
					{/snippet}
					{#snippet trailing()}
						<Button
							type="button"
							variant={!mine.length && !closed && placesOpen(e) > 0 && data.canTake
								? 'primary'
								: 'secondary'}
							size="sm"
							aria-label="Details for {e.title}"
							onclick={() => show(e)}
						>
							{!mine.length && !closed && placesOpen(e) > 0 && data.canTake
								? 'See roles'
								: 'Details'}
						</Button>
					{/snippet}
				</ListRow>
			{/snippet}
		</DayGroups>
	{:else}
		<EmptyState
			title={data.tab === 'mine'
				? 'You are on no events yet'
				: data.tab === 'past'
					? 'No past events yet'
					: 'No events coming up'}
			icon="calendar"
		>
			{data.tab === 'mine'
				? 'When you take a place on an event, or a lead puts you in, it shows here and with your Sundays.'
				: 'When a lead or coordinator adds an event for your team, you will see it here.'}
		</EmptyState>
	{/if}
</div>

<Sheet bind:open title={selected?.title ?? 'Event'}>
	{#if selected}
		<EventDetail
			event={selected}
			today={data.today}
			canTake={data.canTake}
			trained={data.trained}
			{problem}
		/>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Close</Button>
	{/snippet}
</Sheet>
