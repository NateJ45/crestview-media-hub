<script lang="ts">
	// The shared top of every Academy view (/my/learn, Courses, Job paths, Churchfront and the
	// guides home): one title, the view's own line, and the same tabs everywhere, so it is
	// always plain that you are in the place to learn.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { academyTabs } from '#lib/team.js';

	let {
		current,
		lede,
		status,
		actions
	}: { current: string; lede: string; status?: string; actions?: Snippet } = $props();
</script>

<PageHeader title="Academy" sem="academy" {lede} {status} {actions}>
	{#snippet tabs()}
		<Tabs items={academyTabs(page.data.myRoles)} {current} label="Academy" tour="academy-tabs" />
	{/snippet}
</PageHeader>
