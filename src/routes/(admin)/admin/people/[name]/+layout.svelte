<script lang="ts">
	// A person's page with everyone else beside it (DESIGN.md "List pane").
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane
	label="People on the schedule"
	noun="person"
	stepsOnPhone={false}
	items={data.pane}
	current={page.params.name}
	all={{ href: '/my/team/people?team=av&view=roster', label: 'Table' }}
	filters={[
		{ key: 'needs', label: 'Needs you' },
		{ key: 'sunday', label: 'On Sunday' }
	]}
>
	{@render children()}
</ListPane>
