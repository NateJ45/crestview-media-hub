<script lang="ts">
	// Team (calmer hub step 6, docs/REFERENCE.md "Team page"): the page is team/TeamPage.
	import TeamPage from '#lib/components/team/TeamPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<TeamPage {data} />
