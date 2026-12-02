<script lang="ts">
	// One picture or video with the rest of the library beside it (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane
	label="The library"
	items={data.pane}
	current={page.params.id}
	all={{ href: '/admin/media', label: 'Grid' }}
>
	{@render children()}
</ListPane>
