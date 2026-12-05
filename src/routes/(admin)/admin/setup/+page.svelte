<script lang="ts">
	// Rota setup: the Sheet's Setup tab as a settings page (`RotaSetup`, DESIGN.md "Rota setup").
	// Leaders with setup.edit change the service names and times and the swap date, and add a
	// special service, each in a side sheet with one Save. Who the leaders are stays in the Sheet.
	// The hub's own switches are on the Switches tab (/admin/switches).
	import RotaSetup from '#lib/components/admin/RotaSetup.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let adding = $state(false);
</script>

<AdminHeader
	status={data.canEdit
		? 'What the rota Sheet holds now. A change here is saved to the Sheet.'
		: 'Read only. A leader changes these here or in the Setup tab of the Sheet.'}
	primary={data.canEdit && data.setup
		? { label: 'Add a special service', icon: 'plus', onclick: () => (adding = true) }
		: undefined}
/>

<RotaSetup
	setup={data.setup}
	canEdit={data.canEdit}
	flash={form as { ok?: boolean; message?: string } | null}
	swapWords={data.setup?.swapDate ? fmtDay(data.setup.swapDate) : ''}
	bind:adding
/>
