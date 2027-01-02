<script lang="ts">
	// The panel Home's "Needs you" fills an open job in: the same one the Services list and Many weeks
	// use, over the page at every width. Loaded with the first row that can be filled, so nobody who
	// leads nothing ever sends for it.
	import FillPlace, { type FillJob } from '#lib/components/service/FillPlace.svelte';
	import ServicePanel from '#lib/components/service/ServicePanel.svelte';

	let { stamp, onfilled }: { stamp: unknown; onfilled: (job: FillJob) => void } = $props();
	let fill = $state<FillPlace>();
	export const open = (j: FillJob) => fill?.open(j);
</script>

<FillPlace bind:this={fill} {stamp} ahead {onfilled} />
<ServicePanel over />
