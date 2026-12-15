<script lang="ts">
	// Rota setup > Jobs (`TeamJobs`, DESIGN.md "Rota setup").
	import TeamJobs from '#lib/components/admin/TeamJobs.svelte';
	import { Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const any = $derived(data.mine.av || data.mine.creative || data.mine.worship);
</script>

{#if data.own}
	<!-- A leader of a team added in the hub: their own team's list and nobody else's. -->
	<AdminHeader back={{ href: '/admin/all', label: 'All leader pages' }} hideTabs />
	{#each data.own as t (t.team)}
		<Card title={t.name} pad={t.jobs.length ? 'flush' : undefined}>
			{#if t.jobs.length}
				<ul class="ui-list">
					{#each t.jobs as j (j.key)}
						<ListRow title={j.name} />
					{/each}
				</ul>
			{:else}
				<EmptyState icon="list" title="No jobs yet">
					A team added in the hub has no rota jobs of its own yet.
				</EmptyState>
			{/if}
		</Card>
	{/each}
{:else}
	<AdminHeader status={any ? undefined : 'Read only. That team changes its own list.'} />

	<TeamJobs
		catalog={data.catalog}
		mine={data.mine}
		people={data.people}
		marks={data.marks}
		upcoming={data.upcoming}
		flash={form as { ok?: boolean; message?: string } | null}
	/>
{/if}
