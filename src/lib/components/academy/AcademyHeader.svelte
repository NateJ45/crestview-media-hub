<script lang="ts">
	// The shared top of every Academy view (/my/learn, Job paths, Progress, Practice, Churchfront
	// and the guides home): the view's own title as the one h1 with "Academy" as the breadcrumb
	// above it (so the tab title, the screen reader and search all say which page this is), the
	// view's own line, and the same tabs everywhere (`academyTabs`). From 1024px, when the
	// sidebar shows the Academy's places as rows (`data-academy-rows`), the tab strip steps
	// aside: one navigation on screen, never two.
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { warmAcademy } from '#lib/learn-preload.js';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { academyPlace, academyTabs } from '#lib/team.js';

	// Home, Library and Progress are fetched ahead once in an idle moment, so the first tap on
	// one shows at once (learn-preload.ts; docs/PERFORMANCE.md "Academy and guides").
	onMount(() => warmAcademy(page.url.pathname));

	/** The h1 for each tab's page; the home keeps "Academy". */
	const TITLES: Record<string, string> = {
		'/my/learn': 'Academy',
		'/my/learn/library': 'Library',
		'/my/learn/paths': 'My jobs',
		'/my/learn/progress': 'Progress',
		'/my/learn/team': 'Team training'
	};

	let {
		current,
		title,
		lede,
		status,
		actions,
		deep = false
	}: {
		/** The lit tab; by default where the page sits (`academyPlace`). */
		current?: string;
		title?: string;
		lede: string;
		status?: string;
		actions?: Snippet;
		/**
		 * A deep page (a trainer, Practice): on a phone one way back (`academyPlace().back`) and
		 * no Academy chips, so the page's own chip row is the only one. From 1024px nothing
		 * changes: the breadcrumb stays and the sidebar holds the Academy's places.
		 */
		deep?: boolean;
	} = $props();

	// One navigation state (DESIGN.md "Trainers"): the lit tab and the breadcrumb come from the
	// same place, so Practice and the trainers light Paths and say "Academy > Job paths".
	const place = $derived(academyPlace(page.url.pathname));
	const tab = $derived(current ?? place.tab);
	const heading = $derived(title ?? TITLES[tab] ?? 'Academy');
</script>

<PageHeader
	title={heading}
	breadcrumb={heading === 'Academy' ? undefined : place.crumbs}
	back={deep ? place.back : undefined}
	sem="academy"
	{lede}
	{status}
	{actions}
>
	{#snippet tabs()}
		<div class="acad-tabs" class:deep>
			<Tabs
				items={academyTabs(page.data.myRoles)}
				current={tab}
				label="Academy"
				tour="academy-tabs"
				phone="chips"
			/>
		</div>
	{/snippet}
</PageHeader>

<style>
	/* A deep page shows no Academy places on a phone: back is the way out. */
	@media (max-width: 1023.98px) {
		.acad-tabs.deep {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		:global([data-app-shell]:has([data-academy-rows])) .acad-tabs {
			display: none;
		}
	}
</style>
