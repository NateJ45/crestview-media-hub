<script lang="ts">
	// Chat oversight (team chat step 4, DESIGN.md "Reports and chat oversight"): a dashboard, edge
	// to edge. A summary band, then every room a leader may open with its counts (never per person,
	// never a ranking: rooms with an open report first, then the most recent), a Reports chip on
	// a reported room (each report is a Needs you row on Today, where it is decided; the header's
	// primary goes there), and the record of taken-down and hidden messages. Read only apart from Show again on a hidden
	// message (`chat.moderate`).
	import { dashBuild } from '#lib/dash-build.js';
	import { Card, KpiStrip } from '#lib/components/ui/index.js';
	import OversightRecord from '#lib/components/chat/OversightRecord.svelte';
	import OversightRooms from '#lib/components/chat/OversightRooms.svelte';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';
	import UpkeepHead from './UpkeepHead.svelte';
	import type { ChatData } from './types.js';

	let { data: all }: { data: ChatData } = $props();
	const data = $derived(all.chat);
	dashBuild();

	const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
	const reports = $derived(data.totals.reports);
	const gone = $derived(data.totals.down + data.totals.hidden);

	const kpis = $derived([
		{ label: 'Rooms', value: data.totals.rooms, hint: 'Every room you can open' },
		{ label: 'Messages showing', value: data.totals.shown, hint: 'Across all rooms' },
		{
			label: 'Open reports',
			value: reports,
			hint: reports ? 'Decide them on Today' : 'Nothing is waiting on you',
			tone: reports ? ('warn' as const) : ('neutral' as const)
		},
		{
			label: 'Taken down or hidden',
			value: gone,
			hint: gone
				? `${data.totals.down} by the writer, ${data.totals.hidden} by a leader`
				: 'The words stay here for leaders'
		},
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
</script>

<UpkeepHead
	view="chat"
	views={all.views}
	status={reports
		? `${n(reports, 'report is', 'reports are')} waiting on Today.`
		: `Nothing reported. ${n(data.totals.rooms, 'room', 'rooms')}, ${n(data.totals.shown, 'message', 'messages')} showing.`}
	primary={reports ? { label: 'Decide on Today', icon: 'arrow-right', href: '/admin' } : undefined}
/>

<div class="dash">
	<KpiStrip class="s-12" label="Chat at a glance" items={kpis} tour="chat-kpis" />

	<Card class="s-12" sem="chat-oversight" title="Rooms" figure={data.rooms.length} pad="flush">
		<div data-tour="chat-rooms">
			<OversightRooms rooms={data.rooms} minorsIn={data.minorsIn} ago={(iso) => fmtAgo(iso)} />
		</div>
	</Card>

	<Card class="s-12" sem="chat-hidden" title="Taken down and hidden" figure={data.record.length}>
		<div data-tour="chat-record">
			<OversightRecord record={data.record} moderate={data.moderate} ago={(iso) => fmtAgo(iso)} />
		</div>
	</Card>
</div>
