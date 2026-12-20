<script lang="ts">
	// The Jobs part of Rota setup (`TeamJobs`, DESIGN.md "Rota setup"). A leader of a team added in
	// the hub gets their own team's list and nobody else's, with a way back and no menu.
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import type { Catalog } from '#lib/catalog.js';
	import type { SetupData } from '#lib/server/setup-route.js';
	import SetupMenu from './SetupMenu.svelte';
	import TeamJobs from './TeamJobs.svelte';

	let {
		data,
		flash
	}: {
		data: Extract<SetupData, { view: 'jobs' }> & { catalog: Catalog };
		flash: { ok?: boolean; message?: string } | null;
	} = $props();
	const any = $derived(
		data.mine.av || data.mine.creative || data.mine.worship || data.added.length > 0
	);
</script>

{#if data.only}
	<!-- A leader of a team added in the hub: their own team's list and nobody else's. -->
	<AdminHeader title="Jobs" back={{ href: '/admin/all', label: 'Hub settings' }} hideTabs />
{:else}
	<AdminHeader
		title="Rota setup"
		status={any ? undefined : 'Read only. That team changes its own list.'}
	>
		{#snippet actions()}<SetupMenu view="jobs" views={data.views} />{/snippet}
	</AdminHeader>
{/if}

<TeamJobs
	catalog={data.jobs ? { ...data.catalog, jobs: data.jobs } : data.catalog}
	mine={data.mine}
	added={data.added}
	only={data.only}
	people={data.people}
	marks={data.marks}
	upcoming={data.upcoming}
	{flash}
/>
