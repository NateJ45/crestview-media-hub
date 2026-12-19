<script lang="ts">
	// The services, times and places part of Rota setup (`RotaSetup`). Its header holds the page's
	// Show menu and, for a leader who may add one, the one solid button (Add a service).
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import type { Catalog } from '#lib/catalog.js';
	import type { SetupData } from '#lib/server/setup-route.js';
	import RotaSetup from './RotaSetup.svelte';
	import SetupMenu from './SetupMenu.svelte';

	let {
		data,
		flash
	}: {
		data: Extract<SetupData, { view: 'services' }> & { catalog: Catalog };
		flash: { ok?: boolean; message?: string } | null;
	} = $props();
</script>

<AdminHeader
	status={data.canShare ? undefined : 'Read only. A leader changes these here.'}
	primary={data.canShare && data.setup
		? { label: 'Add a service', icon: 'plus', href: '/my/schedule?add=1' }
		: undefined}
>
	{#snippet actions()}<SetupMenu view="services" views={data.views} />{/snippet}
</AdminHeader>

<RotaSetup
	setup={data.setup}
	catalog={data.catalog}
	canEdit={data.canEdit}
	canShare={data.canShare}
	mine={data.mine}
	bandWords={data.bandWords}
	repeats={data.repeats}
	coming={data.coming}
	{flash}
	swapWords={data.setup?.swapDate ? fmtDay(data.setup.swapDate) : ''}
/>
