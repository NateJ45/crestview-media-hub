<script lang="ts">
	// Stream report: the screen is the shared StreamReport component (docs/DESIGN.md "Stream
	// report"). The header's one action opens its "Type in a Sunday" sheet (docked on a phone).
	import StreamReport from '#lib/components/admin/StreamReport.svelte';
	import { fmtDay } from '../format.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let typing = $state(false);
</script>

<AdminHeader
	status={data.date ? `Showing ${fmtDay(data.date)}.` : 'Nothing typed in yet.'}
	primary={data.canEdit
		? { label: 'Type in a Sunday', icon: 'plus', onclick: () => (typing = true) }
		: undefined}
/>

<StreamReport {data} {form} bind:typing />
