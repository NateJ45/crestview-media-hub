<script lang="ts">
	// Creative rota health (docs/DESIGN.md "Creative leaders' desk"): the bench for Photo and Video
	// as stat tiles, then each Creative rota person's load in a table. A pace is a word beside its
	// colour (PACE_WORDS), never colour alone, and never red for doing less.
	import { AutoGrid, Badge, Card, EmptyState, StatTile, Table } from '#lib/components/ui/index.js';
	import { PACE_TONE, PACE_WORDS } from '#lib/rota-health.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const pct = (n: number) => `${Math.round(n * 100)}%`;
	const sundays = (n: number) => `${n} ${n === 1 ? 'Sunday' : 'Sundays'}`;
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">Last 52 weeks, {sundays(data.serviceDays)}</span>
	{/snippet}
</AdminHeader>

<AutoGrid min="14rem" gap="var(--gutter)">
	{#each data.bench as b (b.job)}
		<StatTile
			label="{b.label}: trained"
			value={b.trained}
			hint="{b.learning} learning, {b.needed} wanted. {sundays(
				b.covered
			)} covered. A Sunday with nobody free: {pct(b.short)}"
		/>
	{/each}
</AutoGrid>

<Card title="Each person" figure={String(data.people.length)} pad="flush">
	{#if data.people.length}
		<Table caption="Photo and Video Sundays per person" captionHidden stack>
			<thead>
				<tr>
					<th scope="col">Name</th>
					<th scope="col">Sundays</th>
					<th scope="col">Share</th>
					<th scope="col">Ahead</th>
					<th scope="col">Most a month</th>
				</tr>
			</thead>
			<tbody>
				{#each data.people as p (p.rota)}
					<tr>
						<th scope="row">{p.rota}</th>
						<td data-label="Sundays">{p.served}</td>
						<td data-label="Share">
							<Badge tone={PACE_TONE[p.pace]}>{pct(p.share)}, {PACE_WORDS[p.pace]}</Badge>
						</td>
						<td data-label="Ahead">{p.ahead}</td>
						<td data-label="Most a month">
							{p.maxPerMonth ?? 'Not said'}{p.overMax ? ', went over once' : ''}
						</td>
					</tr>
				{/each}
			</tbody>
		</Table>
	{:else}
		<EmptyState title="Nobody is on the Creative rota yet" icon="team">
			People with Creative rota ticked on the Roster show here.
		</EmptyState>
	{/if}
</Card>
