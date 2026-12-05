<script lang="ts">
	// The Rooms table on Chat oversight (DESIGN.md "Reports and chat oversight"): every room a
	// leader may open, with counts only (never per person, never a ranking: the server sends
	// rooms with an open report first, then the most recent). A column that would say nothing in
	// every row is left out: Reports while nothing is reported, Under-18s while they are not in
	// chat, State while every room is open. One quiet line under the table says what is missing.
	import type { OversightRoom } from '#lib/server/chat.js';
	import DataTable from '../ui/DataTable.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import type { Column } from '../ui/data-table.js';

	let {
		rooms,
		minorsIn,
		ago
	}: {
		rooms: OversightRoom[];
		/** chatMinors: under-18s may be in rooms at all. */
		minorsIn: boolean;
		/** "5 minutes ago", the admin area's own words. */
		ago: (iso: string) => string;
	} = $props();

	const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;

	const KIND: Record<string, string> = {
		team: 'Team room',
		leaders: 'Leaders only',
		custom: 'Made by a leader',
		sunday: 'Sunday crew',
		ask: 'Ask the leaders',
		hub: 'Hub room',
		job: 'Job room',
		first: 'First Sunday'
	};
	const kindOf = (r: OversightRoom) =>
		r.kind === 'thread'
			? r.place.includes('event')
				? 'Event'
				: 'Shoot'
			: (KIND[r.kind] ?? 'Room');

	const PHASE: Record<string, string> = {
		early: 'Opens the Wednesday before',
		over: 'Service over',
		archived: 'Archived'
	};
	/** Words only for a room that is not simply open. */
	const stateOf = (r: OversightRoom) =>
		r.archived ? 'Archived' : r.phase ? (PHASE[r.phase] ?? '') : '';

	const anyReports = $derived(rooms.some((r) => r.reports > 0));
	const anyState = $derived(rooms.some((r) => stateOf(r) !== ''));
	const anyYoung = $derived(minorsIn && rooms.some((r) => r.young));

	const columns = $derived<Column<OversightRoom>[]>([
		{ key: 'title', label: 'Room', type: 'text', role: 'primary', minWidth: '12rem' },
		{
			key: 'kind',
			label: 'Kind',
			type: 'text',
			role: 'secondary',
			minWidth: '9rem',
			value: kindOf
		},
		...(anyReports
			? [
					{
						key: 'reports',
						label: 'Reports',
						type: 'chip' as const,
						role: 'status' as const,
						minWidth: '10rem',
						value: (r: OversightRoom) =>
							r.reports ? n(r.reports, 'open report', 'open reports') : '',
						tone: () => 'warn' as const
					}
				]
			: []),
		{ key: 'shown', label: 'Showing', type: 'number', sortable: true },
		{ key: 'down', label: 'Taken down', type: 'number', role: 'hide' },
		{ key: 'hidden', label: 'Hidden', type: 'number', role: 'hide' },
		...(anyYoung
			? [
					{
						key: 'young',
						label: 'Under-18s',
						type: 'chip' as const,
						role: 'meta' as const,
						value: (r: OversightRoom) => (r.young ? 'May read' : ''),
						tone: () => 'neutral' as const
					}
				]
			: []),
		...(anyState
			? [
					{
						key: 'state',
						label: 'State',
						type: 'text' as const,
						role: 'meta' as const,
						value: stateOf
					}
				]
			: []),
		{
			key: 'last',
			label: 'Last message',
			type: 'text',
			role: 'meta',
			minWidth: '8rem',
			value: (r) => (r.last ? ago(r.last) : 'None yet')
		}
	]);
</script>

<DataTable
	{columns}
	rows={rooms}
	rowKey={(r) => r.id}
	caption="Chat rooms"
	sticky={false}
	href={(r) => r.href}
>
	{#snippet empty()}
		<EmptyState title="No rooms yet" icon="chat">
			Rooms appear here once the team starts talking.
		</EmptyState>
	{/snippet}
</DataTable>
{#if rooms.length}
	<p class="foot">
		{#if !minorsIn}
			Under-18s are not in chat while their setting is off.
		{:else if anyYoung}
			"May read" marks a room someone under 18 could read. It never says who.
		{:else}
			No room here can be read by someone under 18.
		{/if}
		{#if anyReports}A report is decided on Today, where only leaders see who sent it.{/if}
		Counts are per room, never per person.
	</p>
{/if}

<style>
	.foot {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-block-start: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
