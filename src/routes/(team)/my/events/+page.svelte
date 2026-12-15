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
	import { applyAction, deserialize, enhance } from '$app/forms';
	import {
		Button,
		EmptyState,
		Hidden,
		IconButton,
		ListRow,
		PageHeader,
		SectionHeader,
		Sheet,
		StatusChip,
		Tabs
	} from '#lib/components/ui/index.js';
	import { eventTimeWords, isClosed } from '#lib/events.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import { fmtDay } from '#lib/components/health/dates.js';
	import EventCrew from '#lib/components/events/EventCrew.svelte';
	import EventTime from '#lib/components/events/EventTime.svelte';
	import DayGroups from '#lib/components/team/DayGroups.svelte';
	import ChatThread from '#lib/components/chat/ChatThread.svelte';
	import TalkButton from '#lib/components/chat/TalkButton.svelte';
	import EventDetail, { TAKE_FORM } from '#lib/components/events/EventDetail.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { viewParam } from '#lib/view-param.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The view is the URL's ?tab=, read here and not by the load, so a tab click re-slices what
	// the page already holds and never waits for the server (src/lib/view-param.ts).
	const tab = $derived(
		viewParam(page.url, 'tab', ['upcoming', 'mine', 'past'] as const, 'upcoming')
	);
	type Row = (typeof data.upcoming)[number];
	const shown = $derived(data[tab] as Row[]);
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
	const currentHref = $derived(tab === 'upcoming' ? '/my/events' : `/my/events?tab=${tab}`);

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
					(r) =>
						r.join && r.places.length < r.needs && (!r.jobKey || data.trained.includes(r.jobKey))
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

	// The same two claims from the row's menu: the page's own actions, nothing new.
	async function act(action: 'take' | 'giveBack', e: Row, role: string, thanks: string) {
		rowBusy = e.id;
		const body = new FormData();
		if (role) body.set('role', role);
		const res = await fetch(`?/${action}&id=${e.id}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const result = deserialize(await res.text());
		rowBusy = null;
		if (result.type === 'success') {
			await invalidateAll();
			toast.show({ message: thanks, tone: 'ok' });
		} else if (result.type === 'failure')
			toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		else await applyAction(result);
	}

	const short = (name: string) => (name.length <= 12 ? name : 'this');
	/** The row's menu: what the row and its sheet already offer, and only what you may do. */
	const rowMenu = (e: Row) => {
		const can = takeable(e);
		const mine = myRoles(e);
		const closed = isClosed(e, data.today);
		return {
			label: e.title,
			groups: [
				[
					{ label: 'Details', icon: 'chevron' as const, onselect: () => show(e) },
					can.length === 1 && {
						label: `I'll do ${can[0].name}`,
						icon: 'check' as const,
						onselect: () => act('take', e, can[0].id, 'You have a place.')
					},
					can.length > 1 && {
						label: 'See roles',
						icon: 'team' as const,
						onselect: () => show(e)
					}
				],
				!!mine.length &&
					!closed && [
						{
							label: 'Add to my calendar',
							icon: 'calendar' as const,
							href: `/my/events/event.ics?id=${encodeURIComponent(e.id)}`
						},
						{
							label: 'Give it back',
							icon: 'arrow-left' as const,
							onselect: () => act('giveBack', e, '', 'Given back. Thank you for saying.')
						}
					]
			]
		};
	};

	// Beside the list from 1024px: the places you hold, so they are in view from any tab.
	const yours = $derived(data.mine.slice(0, 5));
	const status = $derived(
		data.mine.length
			? data.mine.length === 1
				? '1 place is yours'
				: data.mine.length + ' places are yours'
			: undefined
	);
</script>

<svelte:head><title>Events · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Events"
		lede="Services and events off the Sunday rota for the teams you are on. Take an open place, or give yours back."
		{status}
		menu={data.canManage
			? [{ label: 'Add an event', href: '/admin/events', icon: 'edit' }]
			: undefined}
	/>

	<Tabs items={tabs} current={currentHref} label="Event views" phone="chips" />

	<div class={tab === 'mine' ? '' : 'col-rail'}>
		<div>
			{#if shown.length}
				<DayGroups items={shown} today={data.today} label="Events, by day">
					{#snippet row(e)}
						{@const mine = myRoles(e)}
						{@const closed = isClosed(e, data.today)}
						{@const can = takeable(e)}
						<ListRow
							title={e.title}
							facts={[eventTimeWords(e), e.place, e.teamWords]}
							current={!!mine.length && !closed}
							menu={() => rowMenu(e)}
						>
							{#snippet leading()}<EventTime start={e.start} />{/snippet}
							{#snippet status()}
								<EventCrew roles={e.roles} {closed} />
								{#if closed}<StatusChip label="Over" />{/if}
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
												I'll do {short(can[0].name)}
											</Button>
										</form>
										<IconButton
											icon="chevron"
											label="Details for {e.title}"
											onclick={() => show(e)}
										/>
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
					title={tab === 'mine'
						? 'You are on no events yet'
						: tab === 'past'
							? 'No past events yet'
							: 'No events coming up'}
					icon="calendar"
				>
					{tab === 'mine'
						? 'When you take a place on an event, or a lead puts you in, it shows here and with your Sundays.'
						: 'When a lead or leader adds an event for your team, you will see it here.'}
				</EmptyState>
			{/if}
		</div>
		{#if tab !== 'mine'}
			<aside class="rail from-1024" aria-label="Your places">
				<SectionHeader
					title="Your places"
					count={data.mine.length || undefined}
					link={data.mine.length > yours.length
						? { href: '/my/events?tab=mine', label: 'See all' }
						: undefined}
				/>
				{#if yours.length}
					<ul class="ui-list">
						{#each yours as e (e.id)}
							<ListRow
								title={e.title}
								facts={[
									fmtDay(e.date),
									myRoles(e)
										.map((r) => r.name)
										.join(', ')
								]}
								size="dense"
								onclick={() => show(e)}
							/>
						{/each}
					</ul>
				{:else}
					<p class="quiet">
						You hold no places yet. A place you take, or one a lead gives you, shows here and with
						your Sundays.
					</p>
				{/if}
			</aside>
		{/if}
	</div>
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
