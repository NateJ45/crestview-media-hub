<script lang="ts">
	// All content and its editors as one screen (DESIGN.md "All content and its editors"): the list
	// page itself is drawn alone; every editor under /admin/content is drawn with All content's rows
	// beside it (ui/ListPane), so a leader hops from one thing to the next without going back and the
	// editors are not separate pages to find. An editor whose own records already sit in a pane (the
	// brand kit, a job's words, a training or social list) keeps that pane instead: two panes side by
	// side would squeeze the form.
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import PaneStack from '#lib/components/content/PaneStack.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const BADGE = {
		live: { label: 'Live', tone: 'ok' },
		draft: { label: 'Draft', tone: 'neutral' },
		scheduled: { label: 'Scheduled', tone: 'info' },
		changes: { label: 'Changes', tone: 'warn' }
	} as const;

	const OWN_PANE = /\/content\/(brand|jobs\/\[key\]|links\/\[list\]|social\/\[list\])/;

	// Only the editors that live under this folder: a row that opens another area (Pictures, Guides)
	// would leave the pane behind.
	const items = $derived(
		data.contentGroups.flatMap((g) =>
			g.rows
				.filter((r) => r.href.startsWith('/admin/content/'))
				.map((r) => ({
					key: r.href,
					href: r.href,
					title: r.name,
					meta: g.label,
					badge: r.rowState ? BADGE[r.rowState] : undefined
				}))
		)
	);
	const path = $derived(page.url.pathname);
	const current = $derived(
		items.find((i) => path === i.href || path.startsWith(i.href + '/'))?.key
	);
	const wrap = $derived(
		path !== '/admin/content' && Boolean(current) && !OWN_PANE.test(page.route.id ?? '')
	);
</script>

{#if wrap}
	<ListPane label="Website and words" noun="thing" {items} {current} search>
		<PaneStack>{@render children()}</PaneStack>
	</ListPane>
{:else}
	{@render children()}
{/if}
