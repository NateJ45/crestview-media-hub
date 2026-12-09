<script lang="ts">
	import ShotMapView from '#lib/components/creative/ShotMapView.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import { spotEditHref } from '#lib/shot-spots.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const problem = $derived(
		form && 'suggest' in form ? form.suggest : form && 'choose' in form ? form.choose : null
	);
</script>

<svelte:head>
	<title>Shot spots: {data.map.room} · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Shot spots: {data.map.room}"
		lede="Tap a spot to see the view from there and what works. Hatched areas are kept clear."
		back={{ href: '/my/shoots', label: 'Shoots' }}
		sem="shoots"
		menu={data.canEdit
			? [{ label: 'Edit this map', href: spotEditHref(data.map.id), icon: 'edit' }]
			: []}
	/>
	<ShotMapView
		map={data.map}
		photos={data.photos}
		lit={data.lit}
		choosing={data.choosing}
		canSuggest={data.canSuggest}
		{problem}
	/>
</div>
