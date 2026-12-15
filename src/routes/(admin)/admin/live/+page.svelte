<script lang="ts">
	// Live runs: the planned order against what happened (components/live/LiveRuns.svelte).
	// While a service is being called the header says so and its one action opens the order,
	// where the call is made and followed.
	import { serviceName } from '#lib/catalog.js';
	import LiveRuns from '#lib/components/live/LiveRuns.svelte';
	import { plural } from '#lib/format.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const live = $derived(data.runs.find((r) => r.state === 'live'));
	const waiting = $derived(data.runs.filter((r) => r.state !== 'live' && !r.reported).length);
</script>

<AdminHeader
	status={!data.runs.length
		? undefined
		: live
			? `The ${serviceName(live.service)} service is being called now.`
			: `${plural(data.runs.length, 'run')}${waiting ? `, ${waiting} with no report yet` : ', each with its report'}.`}
	primary={live
		? { label: 'Open the order', icon: 'arrow-right', href: '/my/schedule/next?tab=order' }
		: undefined}
/>
<LiveRuns runs={data.runs} summary={data.summary} people={data.people} opened={data.opened} />
