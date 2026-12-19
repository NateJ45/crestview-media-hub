<script lang="ts">
	// The leaders' fault list, a tab of Gear (only with faults.manage; the load refuses anyone else).
	import FaultBoard from '#lib/components/gear/FaultBoard.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Faults · Gear · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<GearTabs current="/my/gear/faults" />
	<FaultBoard
		faults={data.faults}
		archived={data.archived}
		gearStates={data.gearStates}
		impact={data.impact}
		item={data.item}
		message={form && 'message' in form ? String(form.message) : null}
	/>
</div>
