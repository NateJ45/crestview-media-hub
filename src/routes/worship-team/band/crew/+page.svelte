<script lang="ts">
	// The AV crew for the next few service days: job and first name, per service, with an "Open"
	// chip for a job nobody holds yet (`state-needed`, words first, never red). Someone who may edit
	// the AV rota (`rota.edit`) gets a Change link into the one rota page's Edit view: the AV writer,
	// never a second one here. A worship lead without it only reads (DESIGN.md "Band pages").
	import { page } from '$app/state';
	import { Card, EmptyState, PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import { can } from '#lib/capabilities.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const edits = $derived(can(page.data.myRoles, 'rota.edit'));
	const ROTA_EDIT = '/my/rota?edit=1';
</script>

<svelte:head><title>Band · AV crew · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="The booth crew for the next few Sundays, by first name." />
	<BandTabs />
	{#if data.days.length === 0}
		<EmptyState title="No Sundays on the rota yet" icon="calendar">
			The AV rota shows here once it has Sundays.
		</EmptyState>
	{/if}
	{#each data.days as d (d.date)}
		{#each d.services as sv (sv.title)}
			{@const open = sv.members.filter((m) => m.needed).length}
			<Card
				title={`${d.date ? fmtDay(d.date) : ''}, ${sv.title}`}
				figure={open ? `${open} open` : undefined}
				link={edits ? { href: ROTA_EDIT, label: 'Change' } : undefined}
			>
				{#if sv.time || sv.room}
					<p class="band-note">{[sv.time, sv.room].filter(Boolean).join(' · ')}</p>
				{/if}
				<ul class="band-split">
					{#each sv.members as m, i (m.role + i)}
						<li
							use:contextMenu={() => ({
								label: `${m.role}, ${sv.title}`,
								groups: [
									edits && [
										{
											label: m.needed ? 'Fill this job' : 'Change who does it',
											icon: 'edit',
											href: ROTA_EDIT
										}
									]
								]
							})}
						>
							<span class="band-dim">{m.role}</span>
							{#if m.needed}
								<span><StatusChip state="state-needed" variant="dashed" label="Open" /></span>
							{:else}
								<span>{m.first}</span>
							{/if}
						</li>
					{/each}
				</ul>
			</Card>
		{/each}
	{/each}
</BandPage>
