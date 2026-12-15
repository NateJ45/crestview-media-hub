<script lang="ts">
	// The view tabs of a leader page's destination (admin-nav.ts `adminViews`): ONE row, never a chip row
	// under it (calmer hub, 2026-12-15). A tab with two views draws them in its place; one with more
	// draws them in its place while it is lit (Tabs `views`); the less used pages sit behind "More". A
	// sub-page (no tab of its own) draws nothing here: its header carries a BackLink. Never a strip
	// with nothing lit.
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import { adminViews, flagsWithDesk } from '#lib/admin-nav.js';
	type DeskData = Parameters<typeof flagsWithDesk>[2];

	const views = $derived(
		adminViews(
			page.data.myRoles,
			page.url.pathname,
			flagsWithDesk(page.data.myRoles, page.url.pathname, page.data as DeskData)
		)
	);
	const shown = $derived(views.tabs.length + views.overflow.length > 1 && views.current !== '');
	type Tab = (typeof views.tabs)[number];
	// A tab's views, to draw in its place (Tabs `views`).
	const withViews = (t: Tab) => ({
		...t,
		views: t.children && t.children.length > 1 ? t.children : undefined
	});
</script>

{#if shown}
	<Tabs
		tour="page-tabs"
		items={views.tabs.map((t) => ({
			...withViews(t),
			tour: t.href === '/admin/draft' ? 'tab-draft' : undefined
		}))}
		overflow={views.overflow.map(withViews)}
		current={views.current}
		viewCurrent={views.childCurrent}
		label="Views"
	/>
{/if}
