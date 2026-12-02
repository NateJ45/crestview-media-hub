<script lang="ts">
	// A person's page with everyone else beside it (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane
	label="People on the rota"
	items={data.pane}
	current={page.params.name}
	all={{ href: '/admin/people', label: 'Table' }}
>
	{@render children()}
</ListPane>
