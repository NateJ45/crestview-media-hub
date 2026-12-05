<script lang="ts">
	// The plan sheet, for printing.
	import PlanSheet from '#lib/components/gear/PlanSheet.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.plan.name} sheet · Plans · Gear · Crestview Media Team</title>
</svelte:head>

<div class="page-wrap page-col">
	<span class="screen-only">
		<PageHeader
			title="Plan sheet"
			back={{ href: `/admin/gear/plans/${data.plan.id}`, label: data.plan.name }}
			lede="One page for a meeting. Print it, or choose Save as PDF in the print window."
		/>
	</span>
	<PlanSheet plan={data.plan} map={data.map} room={data.map.room} printed={data.printed} />
</div>
