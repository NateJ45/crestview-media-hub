<script lang="ts">
	// Reports: the report (default), Rota health and the Song log, picked by the Show menu
	// (`?show=`, step 11 part 5). Each part is its own component under components/reports/; the
	// load gives a person only the parts they may open.
	import CreativeHealthView from '#lib/components/reports/CreativeHealthView.svelte';
	import HealthView from '#lib/components/reports/HealthView.svelte';
	import ReportView from '#lib/components/reports/ReportView.svelte';
	import SongsView from '#lib/components/reports/SongsView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.show === 'songs'}
	<SongsView songs={data.songs} nav={data} {form} />
{:else if data.show === 'health'}
	{#if data.team === 'creative'}
		<CreativeHealthView health={data.creativeHealth} nav={data} />
	{:else}
		<HealthView health={data.health} nav={data} {form} />
	{/if}
{:else}
	<ReportView {data} />
{/if}
