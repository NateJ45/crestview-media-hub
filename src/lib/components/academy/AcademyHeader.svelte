<script lang="ts">
	// The shared top of every Academy view (/my/learn, Job paths, Progress, Practice, Churchfront
	// and the guides home): the view's own title as the one h1 with "Academy" as the breadcrumb
	// above it (so the tab title, the screen reader and search all say which page this is), the
	// view's own line, and the same tabs everywhere. The Courses tab appears once a course is
	// published (layout data `hasCourses`).
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { academyTabs } from '#lib/team.js';

	/** The h1 for each tab's page; the home keeps "Academy". */
	const TITLES: Record<string, string> = {
		'/my/learn': 'Academy',
		'/my/learn/courses': 'Courses',
		'/my/learn/paths': 'Job paths',
		'/my/learn/progress': 'Progress',
		'/wiki': 'Guides'
	};

	let {
		current,
		title,
		lede,
		status,
		actions
	}: { current: string; title?: string; lede: string; status?: string; actions?: Snippet } =
		$props();

	const heading = $derived(title ?? TITLES[current] ?? 'Academy');
</script>

<PageHeader
	title={heading}
	breadcrumb={heading === 'Academy' ? undefined : [{ href: '/my/learn', label: 'Academy' }]}
	sem="academy"
	{lede}
	{status}
	{actions}
>
	{#snippet tabs()}
		<Tabs
			items={academyTabs(page.data.myRoles, page.data.hasCourses ?? true)}
			{current}
			label="Academy"
			tour="academy-tabs"
		/>
	{/snippet}
</PageHeader>
