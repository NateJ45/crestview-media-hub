<script lang="ts">
	// The screen lives in the Gear components (page-local CSS and raw controls are budgeted).
	import UpkeepView from '#lib/components/gear/UpkeepView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<UpkeepView {data} {form} />
