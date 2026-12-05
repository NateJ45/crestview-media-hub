<script lang="ts">
	// Stream report: the screen is the shared StreamReport component (docs/DESIGN.md "Stream
	// report"). The header's one button opens its "Type in a Sunday" sheet.
	import { Button } from '#lib/components/ui/index.js';
	import StreamReport from '#lib/components/admin/StreamReport.svelte';
	import { fmtDay } from '../format.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let typing = $state(false);
</script>

<AdminHeader status={data.date ? `Showing ${fmtDay(data.date)}.` : 'Nothing typed in yet.'}>
	{#snippet actions()}
		{#if data.canEdit}
			<Button icon="plus" onclick={() => (typing = true)}>Type in a Sunday</Button>
		{/if}
	{/snippet}
</AdminHeader>

<StreamReport {data} {form} bind:typing />
