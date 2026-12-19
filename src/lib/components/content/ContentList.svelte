<script lang="ts" generics="T">
	// The list template for guides, checklists, team news, public pages and emails: a page
	// header (title, ONE status line, ONE primary "New ..." action, the view tabs under it), a
	// Toolbar (the views, such as Published and Archived, as a row of filter chips with their
	// counts on the left, as on every list in the hub, then the search) and a DataTable. The caller passes the rows of the picked view; this filters
	// them by the search words. Row actions are worded: a row link and/or a "More" Menu in an
	// `actions` column. The search has an icon and a placeholder; an empty list shows its
	// EmptyState without table headers and with no second primary (the header has the one).
	// DESIGN.md "Content lists and editors".
	import type { Snippet } from 'svelte';
	import {
		DataTable,
		Button,
		Field,
		ViewMenu,
		Toolbar,
		type Column,
		type SortState
	} from '#lib/components/ui/index.js';
	import ContentHeader from './ContentHeader.svelte';
	import type { CtxSpec } from '#lib/context-menu.js';

	let {
		embedded = false,
		title,
		lede,
		status,
		primary,
		searchLabel = 'Search',
		searchHint = 'Type to filter',
		searchText,
		views,
		view = $bindable(''),
		viewLegend = 'Show',
		onview,
		start,
		onsearch,
		query = $bindable(''),
		grid,
		columns = [],
		rows = [],
		rowKey = () => 0,
		caption = '',
		href,
		rowmenu,
		cell,
		actions,
		empty,
		before,
		after,
		sort = $bindable(null)
	}: {
		/** A view of a page that has its own header: the status and the action only, no title or tabs. */
		embedded?: boolean;
		/** Overrides the title from the admin nav. */
		title?: string;
		lede?: string;
		/** The one status line ("12 guides, 2 archived"). */
		status?: string;
		/** The page's one primary action (a Button). */
		primary?: Snippet;
		searchLabel?: string;
		/** The search box's placeholder: what to type ("Guide title"). */
		searchHint?: string;
		/** What the search looks at in a row; leave out for no search box. */
		searchText?: (row: T) => string;
		views?: { value: string; label: string; count?: number }[];
		view?: string;
		viewLegend?: string;
		/** Extra controls at the left of the toolbar (a person picker). */
		start?: Snippet;
		/** Called when another view is picked (to load it from the server). */
		onview?: (value: string) => void;
		/** With this, search is a form that asks the server on Search (not a live filter). */
		onsearch?: () => void;
		query?: string;
		/** Replaces the table (a grid of pictures). */
		grid?: Snippet;
		columns?: Column<T>[];
		rows?: readonly T[];
		rowKey?: (row: T) => string | number;
		caption?: string;
		href?: (row: T) => string | null | undefined;
		/** The table's `rowmenu`: a row's context menu (DESIGN.md "Context menus"). */
		rowmenu?: (row: T) => CtxSpec['groups'] | null | undefined | false;
		cell?: Snippet<[T, Column<T>]>;
		actions?: Snippet<[T]>;
		empty?: Snippet;
		/** Messages and one-off cards above the toolbar. */
		before?: Snippet;
		/** Anything below the table. */
		after?: Snippet;
		sort?: SortState;
	} = $props();

	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q || !searchText || onsearch) return rows;
		return rows.filter((r) => searchText(r).toLowerCase().includes(q));
	});
	const uid = $props.id();
</script>

{#if embedded}
	<div class="emb">
		<p>{status ?? ''}</p>
		{@render primary?.()}
	</div>
{:else}
	<ContentHeader {title} {lede} {status} {primary} />
{/if}

{#if before}{@render before()}{/if}

{#snippet lead()}
	{#if start}{@render start()}{/if}
	{#if views}
		<ViewMenu
			label={viewLegend}
			options={views}
			value={view}
			onpick={(v) => {
				if (view === v) return;
				view = v;
				onview?.(v);
			}}
		/>
	{/if}
{/snippet}

{#if searchText || views || onsearch || start}
	<Toolbar tour="list-tools" label="Filter the list" start={views || start ? lead : undefined}>
		{#snippet search()}
			{#if onsearch}
				<form
					role="search"
					style="display: flex; gap: var(--s-3); align-items: flex-end"
					onsubmit={(e) => {
						e.preventDefault();
						onsearch();
					}}
				>
					<div style="flex: 1 1 auto; min-width: 0">
						<Field
							label={searchLabel}
							hideLabel
							id="cl-search-{uid}"
							type="search"
							icon="search"
							placeholder={searchHint}
							autocomplete="off"
							bind:value={query}
						/>
					</div>
					<Button type="submit" variant="secondary">Search</Button>
				</form>
			{:else if searchText}
				<Field
					label={searchLabel}
					hideLabel
					id="cl-search-{uid}"
					type="search"
					icon="search"
					placeholder={searchHint}
					autocomplete="off"
					bind:value={query}
				/>
			{/if}
		{/snippet}
	</Toolbar>
{/if}

{#if grid}
	{@render grid()}
{:else}
	<DataTable
		{columns}
		rows={shown}
		{rowKey}
		{caption}
		{href}
		{rowmenu}
		{cell}
		{actions}
		{empty}
		bind:sort
	/>
{/if}

{#if after}{@render after()}{/if}

<style>
	.emb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
	.emb p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
