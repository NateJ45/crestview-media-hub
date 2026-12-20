<script lang="ts">
	// The leaders' view of the team's Booth map page (`?view=manage`, `gear.manage`): every map
	// (signal and shot spots) opening its editor, "New map", archive and bring back, and the plans on
	// the same page. A map's row leads with its own name (two maps of one room would otherwise read
	// the same), then the room, what kind of map it is and how much is on it. The editors, plan pages,
	// sheets and csv stay at /admin/gear. docs/REFERENCE.md "Booth maps".
	import Notice from '#lib/components/content/Notice.svelte';
	import BlankPanel from '#lib/components/gear/BlankPanel.svelte';
	import MapArchiveButton from '#lib/components/gear/MapArchiveButton.svelte';
	import NewMapForm from '#lib/components/gear/NewMapForm.svelte';
	import PlanNew from '#lib/components/gear/PlanNew.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { mapEditHref } from '#lib/gear-map.js';
	import { STAGE_WORDS, isOpenStage } from '#lib/gear-plan.js';
	import { spotEditHref } from '#lib/shot-spots.js';
	import type { ManageData } from '#lib/server/gear-maps-route.js';

	let {
		manage,
		form = null
	}: {
		manage: ManageData;
		/** What the last action sent back: a message, or the New plan form's problems. */
		form?: { message?: string; problems?: Record<string, string> } | null;
	} = $props();

	// The New plan sheet opens by itself when the page was asked to start a plan ("Start a plan" on
	// Worth replacing?) or the form came back with a problem.
	let adding = $state(false);
	$effect(() => {
		if (manage.preset.map || manage.preset.name || form?.problems) adding = true;
	});
	const open = $derived(manage.plans.filter((p) => isOpenStage(p.stage)));
	const over = $derived(manage.plans.filter((p) => !isOpenStage(p.stage)));
	const facts = (p: (typeof manage.plans)[number]) => [
		p.room,
		STAGE_WORDS[p.stage],
		p.checks ? `${p.checksDone} of ${p.checks} checked` : null
	];
	const mapHref = (m: { id: string; kind: string }) =>
		m.kind === 'shots' ? spotEditHref(m.id) : mapEditHref(m.id);
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="Booth maps and plans"
		back={{ href: '/my/gear', label: 'Gear' }}
		primary={{ label: 'New map', icon: 'plus', href: '#new-map' }}
		menu={manage.planMaps.length
			? [{ label: 'New plan', icon: 'plus', onselect: () => (adding = true) }]
			: undefined}
	/>
	{#if form?.message}<Notice>{form.message}</Notice>{/if}

	<div id="new-map"><NewMapForm rooms={manage.rooms} maps={manage.maps} /></div>

	{#if manage.maps.length}
		<Card title="Maps" figure={manage.maps.length} pad="flush">
			<ul class="ui-list">
				{#each manage.maps as m (m.id)}
					<ListRow
						title={m.name || m.room}
						facts={[
							m.name ? m.room : null,
							m.kind === 'shots' ? 'Shot spots' : 'Signal map',
							m.kind === 'shots'
								? `${m.boxes} ${m.boxes === 1 ? 'spot' : 'spots'}`
								: `${m.boxes} ${m.boxes === 1 ? 'box' : 'boxes'}`
						]}
						href={mapHref(m)}
					>
						{#snippet action()}
							<MapArchiveButton
								id={m.id}
								action="archiveMap"
								label="Archive"
								hiddenLabel={m.name || m.room}
							/>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{:else}
		<BlankPanel>
			<EmptyState art="map" kind="first" title="No booth map yet" icon="layers">
				Draw one for each room, then the team can follow a signal from the desk to the stream.
				{#snippet action()}
					<Button href="/admin/gear/map/new" icon="plus">New map</Button>
				{/snippet}
			</EmptyState>
		</BlankPanel>
	{/if}

	{#if manage.archived.length}
		<Card title="Archived maps" figure={manage.archived.length} pad="flush">
			<ul class="ui-list">
				{#each manage.archived as m (m.id)}
					<ListRow title={m.name || m.room} facts={[m.name ? m.room : null]}>
						{#snippet trailing()}
							<MapArchiveButton
								id={m.id}
								action="unarchiveMap"
								label="Bring back"
								hiddenLabel={m.name || m.room}
							/>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}

	<section id="plans" aria-label="Plans" class="page-col">
		{#if manage.planMaps.length}
			<PlanNew
				bind:open={adding}
				maps={manage.planMaps}
				preset={manage.preset}
				problems={form?.problems ?? {}}
			/>
		{/if}

		{#if open.length}
			<Card title="Open plans" figure={open.length} pad="flush">
				<ul class="ui-list">
					{#each open as p (p.id)}
						<ListRow title={p.name} facts={facts(p)} href="/admin/gear/plans/{p.id}" />
					{/each}
				</ul>
			</Card>
		{:else if manage.planMaps.length}
			<Card title="Open plans">
				<EmptyState art="map" icon="layers" title="No open plans">
					Start one when you want to try a change on the map without touching today's drawing: what
					to add, what to retire and what to check first.
					{#snippet action()}
						<Button icon="plus" onclick={() => (adding = true)}>New plan</Button>
					{/snippet}
				</EmptyState>
			</Card>
		{:else}
			<Card title="Open plans">
				<EmptyState art="map" icon="layers" title="Draw a booth map first">
					A plan is a change to one room's map, so it needs a signal map to change.
				</EmptyState>
			</Card>
		{/if}

		{#if over.length}
			<Card title="Done or dropped plans" figure={over.length} pad="flush">
				<ul class="ui-list">
					{#each over as p (p.id)}
						<ListRow title={p.name} facts={facts(p)} href="/admin/gear/plans/{p.id}">
							{#snippet action()}
								<MapArchiveButton
									id={p.id}
									action="archivePlan"
									label="Archive"
									hiddenLabel={p.name}
								/>
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			</Card>
		{/if}
	</section>
</div>
