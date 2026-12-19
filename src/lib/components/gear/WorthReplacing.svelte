<script lang="ts">
	// "Worth replacing?": for leaders, under the map editor. Boxes with open or recent fault
	// reports, or years behind them, each with the reasons in words and a way to start a plan.
	// It reads, ranks and suggests; it never decides, prices or names a person.
	import { Button, Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import type { ReplaceRow } from '#lib/gear-impact.js';

	let { mapId, rows }: { mapId: string; rows: ReplaceRow[] } = $props();

	const planHref = (r: ReplaceRow) =>
		`/my/gear/map?view=manage&map=${encodeURIComponent(mapId)}&name=${encodeURIComponent(`Replace ${r.name}`.slice(0, 80))}#plans`;
</script>

<Card
	title="Worth replacing?"
	figure={rows.length ? rows.length : undefined}
	pad={rows.length ? 'flush' : 'md'}
>
	{#if rows.length === 0}
		<EmptyState icon="check" title="Nothing stands out">
			Boxes show up here when they have open reports, several in the last year, or a few years
			behind them.
		</EmptyState>
	{:else}
		<ul class="ui-list">
			{#each rows as r (r.boxId)}
				<ListRow title={r.name} facts={r.reasons}>
					{#snippet trailing()}
						<Button href={planHref(r)} variant="secondary" size="sm">Start a plan</Button>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>
