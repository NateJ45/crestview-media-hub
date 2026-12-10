<script lang="ts">
	// One sheet for the booth wall: a big QR code and a line of words. Print at actual size.
	import BoothCode from '#lib/components/admin/BoothCode.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Booth check-in code · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="screen-only">
	<PageHeader
		title="Booth check-in code"
		lede="Print it and put it up in the booth. Scanning opens the I'm here page; the person still has to be signed in and tap the button."
		back={{ href: '/admin/switches#booth', label: 'Switches' }}
	/>
</div>
<BoothCode size={data.size} path={data.path} address={data.address} />
