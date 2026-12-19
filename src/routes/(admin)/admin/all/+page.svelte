<script lang="ts">
	// Hub settings (docs/DESIGN.md "Hub settings"): nine rows, and a find field that reaches every
	// other leader place by its name or by what it does.
	import { Card, EmptyState } from '#lib/components/ui/index.js';
	import FilterBar from '#lib/components/ui/FilterBar.svelte';
	import ListRow from '#lib/components/ui/ListRow.svelte';
	import { semKeyForPath } from '#lib/semantics.js';
	import CoordinatorWeekCard from '#lib/components/tours/CoordinatorWeekCard.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Row = (typeof data.finds)[number];
	let q = $state('');
	const needle = $derived(q.trim().toLowerCase());
	const hit = (r: Row) => `${r.label} ${r.lede} ${r.words ?? ''}`.toLowerCase().includes(needle);
	const shown = $derived(needle ? [...data.pages, ...data.finds].filter(hit) : data.pages);
</script>

<AdminHeader back={{ href: '/my/tools', label: 'Tools and settings' }} hideTabs />

<!-- Moved here from the Needs you page (calmer hub step 3): the first-week steps for a new leader. -->
{#if data.week}
	<CoordinatorWeekCard week={data.week} />
{/if}

<FilterBar
	label="Find a leader page"
	searchLabel="Find a page"
	placeholder="Find a page"
	bind:q
	count={needle
		? `${shown.length} ${shown.length === 1 ? 'page matches' : 'pages match'}`
		: undefined}
	qTour="all-find"
/>

{#if shown.length}
	<Card pad="flush">
		<ul class="ui-list" data-tour="all-groups">
			{#each shown as r (r.href)}
				<!-- ListRow is the <li>: a second one here breaks the page when it wakes up. -->
				<ListRow
					href={r.href}
					title={r.label}
					facts={[r.lede]}
					metaLines={2}
					sem={semKeyForPath(r.href.split('?')[0]) ?? undefined}
				/>
			{/each}
		</ul>
	</Card>
{:else}
	<EmptyState
		kind={needle ? 'filtered' : 'first'}
		icon="search"
		title={needle ? `No page matches “${q.trim()}”` : 'Nothing to set up'}
		onclear={needle ? () => (q = '') : undefined}
	/>
{/if}
