<script lang="ts">
	import ManyWeeks from '#lib/components/schedule/ManyWeeks.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ManyWeeks {data} />
