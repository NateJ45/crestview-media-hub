<script lang="ts">
	// The leaders' list of booth map plans: each is a named change to one room's map.
	import PlanNew from '#lib/components/gear/PlanNew.svelte';
	import MapArchiveButton from '#lib/components/gear/MapArchiveButton.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { STAGE_WORDS, isOpenStage } from '#lib/gear-plan.js';
	import BlankPanel from '#lib/components/gear/BlankPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// The sheet opens by itself when the page was asked to start a plan ("Start a plan" on Worth
	// replacing?) or the form came back with a problem.
	let adding = $state(false);
	$effect(() => {
		if (data.preset.map || data.preset.name || (form && 'problems' in form)) adding = true;
	});
	const open = $derived(data.plans.filter((p) => isOpenStage(p.stage)));
	const over = $derived(data.plans.filter((p) => !isOpenStage(p.stage)));
	const facts = (p: (typeof data.plans)[number]) => [
		p.room,
		STAGE_WORDS[p.stage],
		p.checks ? `${p.checksDone} of ${p.checks} checked` : null
	];
</script>

<svelte:head>
	<title>Plans · Gear · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="adm-col">
	<PageHeader
		title="Plans"
		back={{ href: '/admin/gear', label: 'Gear' }}
		lede="Changes you are weighing for a room. The map shows each as Planned or Retiring until it is installed."
		primary={data.maps.length
			? { label: 'New plan', icon: 'plus', onclick: () => (adding = true) }
			: undefined}
	/>
	{#if form && 'message' in form}<Notice>{form.message}</Notice>{/if}

	{#if data.maps.length}
		<PlanNew
			bind:open={adding}
			maps={data.maps}
			preset={data.preset}
			problems={form && 'problems' in form ? form.problems : {}}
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
	{:else}
		<BlankPanel>
			{#if data.maps.length}
				<EmptyState kind="first" title="No open plans" icon="layers">
					Start one when you want to try a change on the map without touching today's drawing: what
					to add, what to retire and what to check first.
					{#snippet action()}
						<Button icon="plus" onclick={() => (adding = true)}>New plan</Button>
					{/snippet}
				</EmptyState>
			{:else}
				<EmptyState kind="first" title="Draw a booth map first" icon="layers">
					A plan is a change to one room's map, so it needs a map to change.
					{#snippet action()}
						<Button href="/admin/gear/map/new" icon="plus">New map</Button>
					{/snippet}
				</EmptyState>
			{/if}
		</BlankPanel>
	{/if}

	{#if over.length}
		<Card title="Done or dropped" figure={over.length} pad="flush">
			<ul class="ui-list">
				{#each over as p (p.id)}
					<ListRow title={p.name} facts={facts(p)} href="/admin/gear/plans/{p.id}">
						{#snippet trailing()}
							<MapArchiveButton id={p.id} action="archive" label="Archive" />
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}
</div>
