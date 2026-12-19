<script lang="ts">
	// Rota setup (`RotaSetup`, DESIGN.md "Rota setup") and the teams' Jobs (`TeamJobs`), picked by
	// the Show menu (`?show=`, step 11 part 5). Every team's leaders keep the services, the places
	// and special services; AV leaders also keep the times and the swap date. Each in a side sheet
	// with one Save. Adding a service is on Services (`/my/schedule?add=1`). The hub's own switches
	// are on the Switches page. A leader of a team added in the hub has the Jobs part only.
	import SetupJobsView from '#lib/components/admin/SetupJobsView.svelte';
	import SetupServicesView from '#lib/components/admin/SetupServicesView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const flash = $derived(form as { ok?: boolean; message?: string } | null);
</script>

{#if data.view === 'jobs'}
	<SetupJobsView {data} {flash} />
{:else}
	<SetupServicesView {data} {flash} />
{/if}
