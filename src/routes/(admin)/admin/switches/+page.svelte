<script lang="ts">
	// Switches: the hub's own switches as one settings page (the page is `SwitchesFull`). A person
	// who may use only the worship rows (a worship leader) sees only those (`WorshipSwitches`), and
	// nothing of the other switches: the load leaves the rest out of the data.
	import SwitchesFull from '#lib/components/admin/SwitchesFull.svelte';
	import WorshipSwitches from '#lib/components/admin/WorshipSwitches.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import { SettingsPage } from '#lib/components/ui/index.js';
	import type { ComponentProps } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if 'push' in data}
	<SwitchesFull data={data as ComponentProps<typeof SwitchesFull>['data']} {form} />
{:else if data.worship}
	<ContentHeader status="The worship switches." />
	<SettingsPage sections={[{ id: 'worship', label: 'Worship orders' }]} label="On this page">
		<WorshipSwitches worship={data.worship} {form} />
	</SettingsPage>
{/if}
