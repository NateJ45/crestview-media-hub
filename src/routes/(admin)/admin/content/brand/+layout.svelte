<script lang="ts">
	// The brand kit editors with the other lists beside them (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import PaneStack from '#lib/components/content/PaneStack.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane label="Brand kit" noun="list" items={data.pane} current={page.params.list ?? 'files'}>
	<PaneStack>{@render children()}</PaneStack>
</ListPane>
