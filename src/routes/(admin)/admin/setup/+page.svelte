<script lang="ts">
	// Rota setup (`RotaSetup`, DESIGN.md "Rota setup"). Every team's leaders keep the services,
	// the places and special services; AV leaders also keep the times and the swap date. Each in
	// a side sheet with one Save. Adding a service is on Services (`/my/schedule?add=1`). The hub's own switches are on the Switches tab.
	import RotaSetup from '#lib/components/admin/RotaSetup.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader
	status={data.canShare ? undefined : 'Read only. A leader changes these here.'}
	primary={data.canShare && data.setup
		? { label: 'Add a service', icon: 'plus', href: '/my/schedule?add=1' }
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
/>
