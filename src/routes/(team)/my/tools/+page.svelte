<script lang="ts">
	// Tools and settings (docs/REFERENCE.md "Menu and Tools page"): the page is team/ToolsPage.
	import ToolsPage from '#lib/components/team/ToolsPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ToolsPage {data} />
