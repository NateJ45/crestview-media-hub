<script lang="ts">
	// The availability picker: twelve Sundays as tiles filling the width; tap one to say you
	// can't. A day you already have a job on points to "I can't make it" instead. AwayHub saves
	// to the hub first (docs/REFERENCE.md "Away dates in the hub").
	import { page } from '$app/state';
	import { Chip, ChipRow, PageHeader } from '#lib/components/ui/index.js';
	import AwayHub from '#lib/components/team/AwayHub.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Tiles changed in AwayHub and not saved yet.
	let changed = $state(0);

	const away = $derived(data.tiles.filter((t) => t.state === 'away').length);
	// Two views of this page, as chips ("How often" needs the check-in on).
	const view = $derived(
		data.on && page.url.searchParams.get('view') === 'often' ? 'often' : 'days'
	);
	const status = $derived(
		changed
			? `${changed} changed, not saved yet`
			: away
				? `${away} ${away === 1 ? 'day' : 'days'} away`
				: 'Nothing marked'
	);
</script>

<svelte:head><title>When I can't serve · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="When I can't serve"
		lede="Tap the Sundays you can't do, so nobody puts you on."
		{status}
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.on}
		<ChipRow kind="views" label="When I can't serve">
			<Chip label="Days away" selected={view === 'days'} href="/my/availability" replace />
			<Chip
				label="How often"
				selected={view === 'often'}
				href="/my/availability?view=often"
				replace
			/>
		</ChipRow>
	{/if}
	<AwayHub {data} {form} {view} bind:changed />
</div>
