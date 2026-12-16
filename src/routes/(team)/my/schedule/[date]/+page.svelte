<script lang="ts">
	// The service page (docs/SERVICE-PAGE-PLAN.md section 2): header, then the tab's part. People
	// is the plain address; `?tab=` is read here, never in the load. A tab whose part is not built
	// yet is not drawn, and a person who types its address lands on People.
	import { page } from '$app/state';
	import { SERVICE_TAB_IDS, tabsFor, type ServiceTab } from '#lib/service-page.js';
	import { viewParam } from '#lib/view-param.js';
	import ServiceHeader from '#lib/components/service/ServiceHeader.svelte';
	import EmptyDate from '#lib/components/service/EmptyDate.svelte';
	import PeopleTab from '#lib/components/service/PeopleTab.svelte';
	import TimesTab from '#lib/components/service/TimesTab.svelte';
	import FilesTab from '#lib/components/service/FilesTab.svelte';
	import OrderTab from '#lib/components/service/OrderTab.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// A date with nothing on it has no tabs to switch: one quiet line, and the way to the next one.
	const tabList = $derived(data.empty ? [] : tabsFor(data));
	const asked = $derived(viewParam<ServiceTab>(page.url, 'tab', SERVICE_TAB_IDS, 'people'));
	const tab = $derived(tabList.some((t) => t.id === asked) ? asked : 'people');
</script>

<svelte:head>
	<title>{data.header.title}</title>
</svelte:head>

<div class="page-wrap">
	<ServiceHeader
		header={data.header}
		back={data.back}
		{tabList}
		{tab}
		live={data.live}
		yours={data.yours}
	/>

	{#if data.empty}
		<EmptyDate next={data.header.next} />
	{:else if tab === 'people' && data.people}
		<PeopleTab people={data.people} empty={data.empty} lead={data.lead} date={data.date} />
	{:else if tab === 'order' && data.order}
		<OrderTab part={data.order} date={data.date} mine={data.header.you.map((c) => c.service)} />
	{:else if tab === 'times' && data.times}
		<TimesTab times={data.times} empty={data.empty} />
	{:else if tab === 'files' && data.files}
		<FilesTab files={data.files} empty={data.empty} date={data.date} />
	{/if}
</div>
