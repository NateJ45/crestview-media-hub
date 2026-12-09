<script lang="ts">
	// The AV Schedule: the shared Schedule desk (src/lib/components/schedule/ScheduleDesk.svelte,
	// also the full rota's Edit switch) under the leaders' header.
	import ScheduleDesk from '#lib/components/schedule/ScheduleDesk.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ScheduleDesk {data}>
	{#snippet header(actions, meta)}
		<AdminHeader {actions} {meta} />
	{/snippet}
</ScheduleDesk>
