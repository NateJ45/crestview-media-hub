<script lang="ts">
	// A job's wording editor with the other jobs beside it (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane label="Jobs" noun="job" items={data.pane} current={page.params.key}>
	{@render children()}
</ListPane>
