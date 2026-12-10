<script lang="ts">
	// The band rota: services down the page, each seat with a first name or an "Open" chip
	// (`state-needed`, dashed: words first, never red). Your own seat says "(you)". A leader
	// (`band.manage`) gets a Change link on each Sunday, and a row menu on each seat, into the band
	// desk's Schedule on that Sunday: the one writer, never a second one here (DESIGN.md "Band pages").
	import { page } from '$app/state';
	import { Card, EmptyState, PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import { positionName, serviceWords } from '#lib/components/band/band-format.js';
	import { can } from '#lib/capabilities.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const leads = $derived(can(page.data.myRoles, 'band.manage'));
	const deskFor = (date: string) => `/admin/worship/band?day=${encodeURIComponent(date)}`;
	const openCount = (seats: { first: string }[]) => seats.filter((x) => !x.first).length;
</script>

<svelte:head><title>Band · Band rota · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="Who is on the band for the next eight Sundays, by first name." />
	<BandTabs />
	{#if data.services.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			{#if leads}
				Set up the band Sundays on the band desk and they show here.
			{:else}
				The worship leader sets these up. They show here once they do.
			{/if}
		</EmptyState>
	{/if}
	{#each data.services as s (s.key)}
		{@const open = openCount(s.seats)}
		<Card
			title={`${fmtDay(s.date)}, ${serviceWords(s.kind, s.name)}`}
			figure={open ? `${open} open` : undefined}
			link={leads ? { href: deskFor(s.date), label: 'Change' } : undefined}
		>
			<ul class="band-split">
				{#each s.seats as x, i (x.positionId + i)}
					{@const pos = positionName(data.positions, x.positionId)}
					<li
						use:contextMenu={() => ({
							label: `${pos}, ${fmtDay(s.date)}`,
							groups: [
								leads && [
									{
										label: x.first ? 'Change who plays' : 'Fill this seat',
										icon: 'edit',
										href: deskFor(s.date)
									}
								]
							]
						})}
					>
						<span class="band-dim">{pos}</span>
						{#if x.first}
							<span class:band-you={x.mine}>{x.first}{x.mine ? ' (you)' : ''}</span>
						{:else}
							<span><StatusChip state="state-needed" variant="dashed" label="Open" /></span>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	{/each}
</BandPage>
