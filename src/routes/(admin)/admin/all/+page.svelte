<script lang="ts">
	// The leaders' index: search on top, then every leader page this person may open, in the
	// seven destinations, one line each (docs/DESIGN.md "Leaders' index"). A browsable version of
	// the command palette: the sidebar stays seven destinations, this lists what is behind them. A row
	// is a name alone; what the page is for (and its other views) is only searched.
	import { Card, EmptyState } from '#lib/components/ui/index.js';
	import AutoGrid from '#lib/components/ui/AutoGrid.svelte';
	import FilterBar from '#lib/components/ui/FilterBar.svelte';
	import ListRow from '#lib/components/ui/ListRow.svelte';
	import { semKeyForPath } from '#lib/semantics.js';
	import { WORKSPACE_LABELS } from '#lib/team-focus.js';
	import CoordinatorWeekCard from '#lib/components/tours/CoordinatorWeekCard.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// A per-team row names its team when the index shows more than one (DESIGN.md "Leaders' index").
	const title = (r: (typeof data.groups)[number]['rows'][number]) =>
		r.team ? `${r.label}, ${WORKSPACE_LABELS[r.team]}` : r.label;
	// What the find field also matches: the lede and the other views ("Also: Series, Loop").
	const meta = (r: (typeof data.groups)[number]['rows'][number]) =>
		r.views.length ? `${r.lede} Also: ${r.views.join(', ')}.` : r.lede;

	let q = $state('');
	const needle = $derived(q.trim().toLowerCase());
	const shown = $derived(
		data.groups
			.map((g) => ({
				...g,
				rows: needle
					? g.rows.filter((r) => `${title(r)} ${meta(r)} ${g.label}`.toLowerCase().includes(needle))
					: g.rows
			}))
			.filter((g) => g.rows.length)
	);
	const count = $derived(shown.reduce((n, g) => n + g.rows.length, 0));
	const total = $derived(data.groups.reduce((n, g) => n + g.rows.length, 0));
</script>

<AdminHeader
	status="{total} {total === 1 ? 'page' : 'pages'} you can open"
	back={{ href: '/my/tools', label: 'Tools and settings' }}
	hideTabs
/>

<!-- Moved here from the Needs you page (calmer hub step 3): the first-week steps for a new leader. -->
{#if data.week}
	<CoordinatorWeekCard week={data.week} />
{/if}

<FilterBar
	label="Find a leader page"
	searchLabel="Find a page"
	placeholder="Find a page"
	bind:q
	count={needle ? `${count} ${count === 1 ? 'page matches' : 'pages match'}` : undefined}
	qTour="all-find"
/>

{#if shown.length}
	<AutoGrid min="22rem" gap="var(--gutter)" pack tour="all-groups">
		{#each shown as g (g.key)}
			<Card title={g.label} figure={String(g.rows.length)} pad="flush">
				<ul class="ui-list">
					{#each g.rows as r (r.href)}
						<!-- ListRow is the <li>: a second one here breaks the page when it wakes up. -->
						<ListRow href={r.href} title={title(r)} sem={semKeyForPath(r.href) ?? undefined} />
					{/each}
				</ul>
			</Card>
		{/each}
	</AutoGrid>
{:else}
	<EmptyState
		kind="filtered"
		icon="search"
		title="No page matches “{q.trim()}”"
		onclear={() => (q = '')}
	/>
{/if}
