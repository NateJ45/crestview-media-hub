<script lang="ts">
	// Switches: the hub's own switches as one settings page (`SwitchesFull`), Links and checks
	// (`LinksView`) and Booth links (`BoothLinks`), picked by the Show menu (`?show=`, step 11 part
	// 5). A person who may use only the worship rows (a worship leader) sees only those
	// (`WorshipOnlyView`), and an editor only Links and checks: the load leaves the rest out of the
	// data.
	import BoothLinks from '#lib/components/admin/BoothLinks.svelte';
	import SwitchesFull from '#lib/components/admin/SwitchesFull.svelte';
	import type { SwitchesFullData, WorshipOnlyData } from '#lib/components/switches/types.js';
	import LinksView from '#lib/components/switches/LinksView.svelte';
	import WorshipOnlyView from '#lib/components/switches/WorshipOnlyView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.view === 'links'}
	<LinksView {data} />
{:else if data.view === 'booth'}
	<BoothLinks {data} form={form ?? null} views={data.views} />
{:else if 'push' in data}
	<SwitchesFull data={data as SwitchesFullData} {form} />
{:else}
	<WorshipOnlyView data={data as WorshipOnlyData} {form} />
{/if}
