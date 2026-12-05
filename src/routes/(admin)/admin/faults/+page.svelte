<script lang="ts">
	import FaultBoard from '#lib/components/gear/FaultBoard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<FaultBoard
	faults={data.faults}
	archived={data.archived}
	gearStates={data.gearStates}
	impact={data.impact}
	item={data.item}
	message={form && 'message' in form ? String(form.message) : null}
/>
