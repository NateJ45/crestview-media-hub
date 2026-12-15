<script lang="ts">
	// Rota setup > Jobs (`TeamJobs`, DESIGN.md "Rota setup").
	import TeamJobs from '#lib/components/admin/TeamJobs.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const any = $derived(
		data.mine.av || data.mine.creative || data.mine.worship || data.added.length > 0
	);
	const flash = $derived(form as { ok?: boolean; message?: string } | null);
</script>

{#if data.only}
	<!-- A leader of a team added in the hub: their own team's list and nobody else's. -->
	<AdminHeader back={{ href: '/admin/all', label: 'All leader pages' }} hideTabs />
{:else}
	<AdminHeader status={any ? undefined : 'Read only. That team changes its own list.'} />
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
