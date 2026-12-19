<script lang="ts">
	// Safeguarding: up to three parts on one page, each for who holds its capability (the load leaves a part
	// out of the data otherwise). Dates is the training dates, Under 18s the list a pastor may read, Linked
	// children a guardian's asks. With one part there is no row of tabs. The view is the URL's ?view=, read
	// here and not by the load (src/lib/view-param.ts).
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import type { DeskHeader } from '#lib/components/people/desk-head.js';
	import ChildrenDesk from '#lib/components/safeguarding/ChildrenDesk.svelte';
	import DatesDesk from '#lib/components/safeguarding/DatesDesk.svelte';
	import Under18Desk from '#lib/components/safeguarding/Under18Desk.svelte';
	import { viewParam } from '#lib/view-param.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PARTS = [
		{ view: 'dates', label: 'Dates', has: () => !!data.datesDesk },
		{ view: 'under-18', label: 'Under 18s', has: () => !!data.under18 },
		{ view: 'children', label: 'Linked children', has: () => !!data.children }
	] as const;
	const open = $derived(PARTS.filter((p) => p.has()));
	const views = $derived(open.map((p) => p.view));
	// A part this person may not have is the first one they do (never an empty page).
	const view = $derived(viewParam(page.url, 'view', views, views[0] ?? 'dates'));
	const tabs = $derived(
		open.map((p, i) => ({
			href: i === 0 ? '/admin/people/safeguarding' : `/admin/people/safeguarding?view=${p.view}`,
			label: p.label
		}))
	);
	const current = $derived(tabs[Math.max(0, views.indexOf(view))]?.href);
</script>

{#snippet head(h: DeskHeader)}
	<AdminHeader title="Safeguarding" {...h} />
	{#if tabs.length > 1}
		<Tabs items={tabs} {current} label="Safeguarding" phone="chips" />
	{/if}
{/snippet}

{#if view === 'dates' && data.datesDesk}
	<DatesDesk desk={data.datesDesk} {form} {head} />
{:else if view === 'under-18' && data.under18}
	<Under18Desk desk={data.under18} {head} />
{:else if view === 'children' && data.children}
	<ChildrenDesk desk={data.children} {form} {head} />
{/if}
