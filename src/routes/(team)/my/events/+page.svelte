<script lang="ts">
	import { countLabel } from '#lib/components/ui/zero.js';
	// Events: the things off the Sunday grid for the teams you are on. Upcoming, Mine and Past
	// are views (chips below 1024px, tabs from there; never columns). Each row is a date tile, the
	// event, when and where, its team as a word and the places open. With exactly one open role
	// the person may take, the row's button is "I'll do this" and takes it in one tap (the same
	// guarded claim; a toast says so and the row's words change in place); otherwise "See roles"
	// or "Details" opens the sheet (from the right from 1024px) with the facts, each role with
	// who has it (first names) and "Give it back". Calm states: a full event is "Full", a role
	// for someone trained says so, never red. Nothing emails anyone.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		EmptyState,
		Hidden,
		IconButton,
		ListRow,
		PageHeader,
		Sheet,
		StatusChip,
		Tabs
	} from '#lib/components/ui/index.js';
	import { eventTimeWords, isClosed, openWords } from '#lib/events.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import DateTile from '#lib/components/team/DateTile.svelte';
	import DayGroups from '#lib/components/team/DayGroups.svelte';
	import ChatThread from '#lib/components/chat/ChatThread.svelte';
	import TalkButton from '#lib/components/chat/TalkButton.svelte';
	import EventDetail, { TAKE_FORM } from '#lib/components/events/EventDetail.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = (typeof data.upcoming)[number];
	const shown = $derived(data[data.tab] as Row[]);
	const everything = $derived([...data.upcoming, ...data.mine, ...data.past]);
	const tabs = $derived([
		{
			href: '/my/events',
			label: countLabel('Upcoming', data.upcoming.length),
			sem: 'next-sundays'
		},
		{ href: '/my/events?tab=mine', label: countLabel('Mine', data.mine.length), sem: 'details' },
		{ href: '/my/events?tab=past', label: countLabel('Past', data.past.length), sem: 'logs' }
	]);
	const currentHref = $derived(
		data.tab === 'upcoming' ? '/my/events' : `/my/events?tab=${data.tab}`
	);

	let selectedId = $state<string | null>(null);
	let open = $state(false);
	let busy = $state(false);
	let rowBusy = $state<string | null>(null);
	let chatOpen = $state(false);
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
	// The roles this person may take now (the server checks again on the claim).
	const takeable = (e: Row) =>
		!data.canTake || isClosed(e, data.today) || myRoles(e).length
			? []
			: e.roles.filter(
					(r) => r.places.length < r.needs && (!r.jobKey || data.trained.includes(r.jobKey))
				);
	const problem = $derived(
		form && 'message' in form && form.id === selectedId ? String(form.message) : null
	);

	// One tap on the row: the claim, then a toast. A place that has just gone says so calmly.
	const takeFromRow = (e: Row) => () => {
		rowBusy = e.id;
		return async ({
			result,
			update
		}: {
			result: { type: string; data?: Record<string, unknown> };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false });
			rowBusy = null;
			if (result.type === 'success') toast.show({ message: 'You have a place.', tone: 'ok' });
			else if (result.type === 'failure')
				toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		};
	};
</script>

<svelte:head><title>Events · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Events"
		lede="Services and events off the Sunday rota for the teams you are on. Take an open place, or give yours back."
		menu={data.canManage
			? [{ label: 'Add an event', href: '/admin/events', icon: 'edit' }]
			: undefined}
	/>

	<Tabs items={tabs} current={currentHref} label="Event views" phone="chips" />

	{#if shown.length}
		<DayGroups items={shown} today={data.today} label="Events, by day">
			{#snippet row(e)}
				{@const mine = myRoles(e)}
				{@const closed = isClosed(e, data.today)}
				{@const can = takeable(e)}
				<ListRow title={e.title} facts={[eventTimeWords(e), e.place]}>
					{#snippet leading()}<DateTile date={e.date} />{/snippet}
					{#snippet status()}
						<Badge>{TEAM_LABELS[e.team]}</Badge>
						{#if mine.length}
							<StatusChip
								state="state-confirmed"
								label="You: {mine.map((r) => r.name).join(', ')}"
							/>
						{:else if closed}
							<StatusChip label="Over" />
						{:else}
							<StatusChip label={openWords(e)} />
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if can.length === 1}
							<span class="cluster tight">
								<form method="POST" action="?/take&id={e.id}" use:enhance={takeFromRow(e)}>
									<Hidden fields={{ role: can[0].id }} />
									<Button
										type="submit"
										size="sm"
										busy={rowBusy === e.id}
										aria-label="I'll do {can[0].name} at {e.title}"
									>
										I'll do this
									</Button>
								</form>
								<IconButton icon="chevron" label="Details for {e.title}" onclick={() => show(e)} />
							</span>
						{:else}
							<Button
								type="button"
								variant={can.length > 1 ? 'primary' : 'secondary'}
								size="sm"
								aria-label="{can.length > 1 ? 'See roles' : 'Details'} for {e.title}"
								onclick={() => show(e)}
							>
								{can.length > 1 ? 'See roles' : 'Details'}
							</Button>
						{/if}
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
				: 'When a lead or leader adds an event for your team, you will see it here.'}
		</EmptyState>
	{/if}
</div>

{#snippet take()}
	<Button type="submit" form={TAKE_FORM} {busy} busyLabel="Taking">I'll do this</Button>
{/snippet}

<Sheet
	bind:open
	title={selected?.title ?? 'Event'}
	side="right"
	veil="light"
	closeLabel="Close"
	footer={selected && takeable(selected).length === 1 ? take : undefined}
>
	{#if selected}
		<EventDetail
			event={selected}
			today={data.today}
			canTake={data.canTake}
			trained={data.trained}
			{problem}
			bind:busy
		/>
		{#if data.chat}
			<div class="talk">
				<Button variant="secondary" icon="chat" onclick={() => (chatOpen = true)}>
					Talk about this
				</Button>
			</div>
		{/if}
	{/if}
</Sheet>

{#if selected && data.chat}
	<ChatThread kind="event" id={selected.id} bind:open={chatOpen} subtitle={selected.title} />
{/if}
