<script lang="ts">
	// A training-links editor with the other lists beside it (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import PaneStack from '#lib/components/content/PaneStack.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane label="Training links" noun="list" items={data.pane} current={page.params.list}>
	<PaneStack>{@render children()}</PaneStack>
</ListPane>
