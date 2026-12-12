<script lang="ts">
	// The view tabs of a leader page's destination (admin-nav.ts `adminViews`): one row of tabs, the
	// less used views behind its "More" menu, and under it, when the lit tab is one page with
	// several views (Prep: Needed, Series, Loop), a quiet row of chips. A tab with exactly two views
	// (Events and Shoots) draws them in the strip itself below 640px instead (Tabs `views`), so a
	// phone page has at most two rows of navigation (flow audit 2026-12-11, package 3). A sub-page
	// (no tab of its own) draws nothing here: its header carries a BackLink instead. Never a strip
	// with nothing lit.
	import { page } from '$app/state';
	import { Chip, ChipRow, Tabs } from '#lib/components/ui/index.js';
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
	// A tab's two views, to draw in its place on a phone (more than two keep the chip row).
	const withViews = (t: Tab) => ({
		...t,
		views: t.children?.length === 2 ? t.children : undefined
	});
	const pair = $derived(views.children.length === 2);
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
	{#if views.children.length > 1}
		<div class="kids" class:pair>
			<ChipRow
				kind="views"
				label="{views.tabs.concat(views.overflow).find((t) => t.href === views.current)
					?.label} views"
			>
				{#each views.children as c (c.href)}
					<Chip href={c.href} label={c.label} selected={c.href === views.childCurrent} />
				{/each}
			</ChipRow>
		</div>
	{/if}
{/if}

<style>
	.kids {
		margin-top: var(--s-3);
	}
	/* Two views are in the strip itself below 640px. */
	@media (max-width: 639.98px) {
		.kids.pair {
			display: none;
		}
	}
</style>
