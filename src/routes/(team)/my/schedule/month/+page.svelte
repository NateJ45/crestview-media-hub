<script lang="ts">
	import MonthSheet from '#lib/components/team/MonthSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Rota for the month</title></svelte:head>

<div class="page-wrap page-col">
	<MonthSheet month={data.month} days={data.days} base="/my/schedule" />
</div>
