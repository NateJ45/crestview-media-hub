<script lang="ts">
	// One picture or video with the rest of the library beside it, as tiles (DESIGN.md "List
	// pane"): a picture is known by looking at it.
	import { page } from '$app/state';
	import ListPane from '#lib/components/ui/ListPane.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ListPane
	label="The library"
	noun="picture"
	layout="grid"
	items={data.pane}
	current={page.params.id}
	all={{ href: '/admin/media', label: 'Grid' }}
	filters={[
		{ key: 'needs', label: 'Needs details' },
		{ key: 'private', label: 'Not public' }
	]}
>
	{@render children()}
</ListPane>
