<script lang="ts">
	// Rota setup (`RotaSetup`, DESIGN.md "Rota setup"). Every team's leaders keep the services,
	// the places and special services; AV leaders also keep the times and the swap date. Each in
	// a side sheet with one Save. The hub's own switches are on the Switches tab.
	import { untrack } from 'svelte';
	import RotaSetup from '#lib/components/admin/RotaSetup.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let adding = $state(untrack(() => data.add && data.canShare));
</script>

<AdminHeader
	status={data.canShare ? 'What the rota uses now.' : 'Read only. A leader changes these here.'}
	primary={data.canShare && data.setup
		? { label: 'Add a special service', icon: 'plus', onclick: () => (adding = true) }
		: undefined}
/>

<RotaSetup
	setup={data.setup}
	catalog={data.catalog}
	canEdit={data.canEdit}
	canShare={data.canShare}
	mine={data.mine}
	bandWords={data.bandWords}
	repeats={data.repeats}
	coming={data.coming}
	flash={form as { ok?: boolean; message?: string } | null}
	swapWords={data.setup?.swapDate ? fmtDay(data.setup.swapDate) : ''}
	bind:adding
/>
