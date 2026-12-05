<script lang="ts">
	// One gear item with the rest of the equipment beside it (DESIGN.md "List pane"): records
	// only, never page links. Narrower than the pane's width the item is drawn alone under a
	// slim Previous / Next bar.
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane
	label="Gear"
	noun="item"
	items={data.pane}
	current={page.params.id}
	all={{ href: '/my/gear', label: 'Table' }}
	filters={[{ key: 'attention', label: 'Needs attention' }]}
>
	{@render children()}
</ListPane>
