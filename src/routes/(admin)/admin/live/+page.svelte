<script lang="ts">
	// Live runs: the planned order against what happened (components/live/LiveRuns.svelte).
	import LiveRuns from '#lib/components/live/LiveRuns.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminHeader />
<LiveRuns runs={data.runs} summary={data.summary} people={data.people} opened={data.opened} />
