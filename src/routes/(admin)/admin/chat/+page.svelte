<script lang="ts">
	// Chat oversight (team chat step 4, DESIGN.md "Reports and chat oversight"): a dashboard, edge
	// to edge. A summary band, then every room a leader may open with its counts (never per person,
	// never a ranking: rooms with an open report first, then the most recent), the open reports
	// (each one is a Needs you row on Today, where it is decided), and the record of taken-down and
	// hidden messages. Read only apart from Show again on a hidden message (`chat.moderate`).
	import { dashBuild } from '#lib/dash-build.js';
	import { Card, DataTable, EmptyState, KpiStrip } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import OversightRecord from '#lib/components/chat/OversightRecord.svelte';
	import OversightReports from '#lib/components/chat/OversightReports.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	dashBuild();
	type Room = (typeof data.rooms)[number];

	const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
	const PHASE: Record<string, string> = {
		early: 'Opens the Wednesday before',
		open: 'Open',
		over: 'Service over',
		archived: 'Archived'
	};
	const stateOf = (r: Room) =>
		r.archived ? 'Archived' : r.phase ? (PHASE[r.phase] ?? '') : 'Open';

	const kpis = $derived([
		{ label: 'Rooms', value: data.totals.rooms, hint: 'Every room you can open' },
		{ label: 'Messages showing', value: data.totals.shown, hint: 'Across all rooms' },
		{
			label: 'Open reports',
			value: data.totals.reports,
			hint: data.totals.reports ? 'Decide them on Today' : 'Nothing waiting',
			tone: data.totals.reports ? ('warn' as const) : ('neutral' as const)
		},
		{ label: 'Taken down', value: data.totals.down, hint: 'By the writer' },
		{ label: 'Hidden', value: data.totals.hidden, hint: 'By a leader' },
		// Voice minutes this month (participant-minutes), shown while voice rooms are switched on.
		...(data.voice
			? [
					{
						label: 'Voice minutes this month',
						value: data.voice.minutes,
						hint: !data.voice.keys
							? 'The Realtime keys are not set'
							: data.voice.minutes >= data.voice.cap
								? 'Resting until the 1st'
								: `Of ${data.voice.cap.toLocaleString('en-US')}, ${n(data.voice.joins, 'join', 'joins')}`,
						tone: 'neutral' as const
					}
				]
			: [])
	]);

	const columns: Column<Room>[] = [
		{ key: 'title', label: 'Room', type: 'text', role: 'primary', minWidth: '10rem' },
		{ key: 'place', label: 'Where', type: 'text', role: 'secondary' },
		{
			key: 'reports',
			label: 'Reports',
			type: 'chip',
			role: 'status',
			value: (r) => (r.reports ? n(r.reports, 'open report', 'open reports') : ''),
			tone: () => 'warn'
		},
		{ key: 'shown', label: 'Showing', type: 'number', sortable: true },
		{ key: 'down', label: 'Taken down', type: 'number', role: 'hide' },
		{ key: 'hidden', label: 'Hidden', type: 'number', role: 'hide' },
		{
			key: 'young',
			label: 'Under-18s',
			type: 'chip',
			role: 'meta',
			value: (r) => (r.young ? 'May read' : ''),
			tone: () => 'neutral'
		},
		{ key: 'state', label: 'State', type: 'text', role: 'meta', value: stateOf },
		{
			key: 'last',
			label: 'Last message',
			type: 'text',
			role: 'meta',
			value: (r) => (r.last ? fmtAgo(r.last) : 'None yet')
		}
	];
</script>

<AdminHeader
	status="{n(data.totals.rooms, 'room', 'rooms')}, {n(
		data.totals.shown,
		'message',
		'messages'
	)} showing. Counts only, never who wrote what."
/>

<div class="dash">
	<KpiStrip class="s-12" label="Chat at a glance" items={kpis} tour="chat-kpis" />

	<Card class="s-8 m-12" sem="chat-oversight" title="Rooms" figure={data.rooms.length} pad="flush">
		<div data-tour="chat-rooms">
			<DataTable
				{columns}
				rows={data.rooms}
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
		</div>
	</Card>

	<Card
		class="s-4 m-12"
		sem="chat-report"
		title="Open reports"
		figure={data.totals.reports}
		link={data.totals.reports ? { href: '/admin', label: 'Decide on Today' } : undefined}
	>
		<OversightReports rooms={data.rooms} minorsIn={data.minorsIn} />
	</Card>

	<Card class="s-12" sem="chat-hidden" title="Taken down and hidden" figure={data.record.length}>
		<div data-tour="chat-record">
			<OversightRecord record={data.record} moderate={data.moderate} ago={(iso) => fmtAgo(iso)} />
		</div>
	</Card>
</div>
