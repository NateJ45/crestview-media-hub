<script lang="ts">
	// The Switches page for a person who may use only the worship rows (a worship leader): those
	// rows (`WorshipSwitches`) and nothing of the other switches, because the load leaves the rest
	// out of the data.
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import WorshipSwitches from '#lib/components/admin/WorshipSwitches.svelte';
	import { SettingsPage } from '#lib/components/ui/index.js';
	import ShowMenu from './ShowMenu.svelte';
	import type { WorshipOnlyData } from './types.js';

	let { data, form }: { data: WorshipOnlyData; form: Record<string, unknown> | null | undefined } =
		$props();
</script>

<ContentHeader status="The worship switches.">
	{#snippet primary()}<ShowMenu view="switches" views={data.views} />{/snippet}
</ContentHeader>
{#if data.worship}
	<SettingsPage sections={[{ id: 'worship', label: 'Worship orders' }]} label="On this page">
		<WorshipSwitches worship={data.worship} {form} />
	</SettingsPage>
{/if}
