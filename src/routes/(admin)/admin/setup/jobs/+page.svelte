<script lang="ts">
	// Rota setup > Jobs (`TeamJobs`, DESIGN.md "Rota setup").
	import TeamJobs from '#lib/components/admin/TeamJobs.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const any = $derived(data.mine.av || data.mine.creative);
</script>

<AdminHeader status={any ? "Each team's jobs." : 'Read only. That team changes its own list.'} />

<TeamJobs
	catalog={data.catalog}
	mine={data.mine}
	canBand={data.canBand}
	people={data.people}
	marks={data.marks}
	upcoming={data.upcoming}
	flash={form as { ok?: boolean; message?: string } | null}
/>
