<script lang="ts">
	// The leaders' list of booth map plans: each is a named change to one room's map.
	import PlanNew from '#lib/components/gear/PlanNew.svelte';
	import MapArchiveButton from '#lib/components/gear/MapArchiveButton.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { STAGE_WORDS, isOpenStage } from '#lib/gear-plan.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const open = $derived(data.plans.filter((p) => isOpenStage(p.stage)));
	const over = $derived(data.plans.filter((p) => !isOpenStage(p.stage)));
	const facts = (p: (typeof data.plans)[number]) => [
		p.room,
		STAGE_WORDS[p.stage],
		p.checks ? `${p.checksDone} of ${p.checks} checked` : null
	];
</script>

<svelte:head><title>Plans · Gear · Leaders · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Plans"
		back={{ href: '/admin/gear', label: 'Gear' }}
		lede="A plan is a change you are thinking about for a room: what to add, what to retire, and what to check first. The map shows it as Planned or Retiring until you mark it installed."
	/>
	{#if form && 'message' in form}<Notice>{form.message}</Notice>{/if}

	{#if data.maps.length}
		<PlanNew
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
		<EmptyState title="No plans yet" icon="layers">
			Start one above when you want to try a change on the map without touching today's drawing.
		</EmptyState>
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
