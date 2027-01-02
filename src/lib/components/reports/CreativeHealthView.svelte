<script lang="ts">
	// Creative rota health (docs/DESIGN.md "Creative leaders' desk"): the bench for Photo and Video
	// as stat tiles, then each Creative rota person's load in a table. A pace is a word beside its
	// colour (PACE_WORDS), never colour alone, and never red for doing less.
	import { page } from '$app/state';
	import {
		AutoGrid,
		Badge,
		Button,
		Card,
		EmptyState,
		StatTile,
		Table,
		Toolbar
	} from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { PACE_TONE, PACE_WORDS } from '#lib/rota-health.js';
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import ShowMenu from './ShowMenu.svelte';
	import type { CreativeHealthData, ReportsNav } from './types.js';

	let { health: data, nav }: { health: CreativeHealthData; nav: ReportsNav } = $props();
	// The empty list invites the next step for someone who may take it (DESIGN.md "Empty states").
	const mayAdd = $derived(can(page.data.myRoles ?? [], 'roster.edit', 'creative'));
	const pct = (n: number) => `${Math.round(n * 100)}%`;
	const sundays = (n: number) => `${n} ${n === 1 ? 'Sunday' : 'Sundays'}`;
</script>

<AdminHeader title={nav.shows.length > 1 ? 'Reports' : 'Rota health'}>
	{#snippet meta()}
		<span class="adm-meta">Last 52 weeks, {sundays(data.serviceDays)}</span>
	{/snippet}
</AdminHeader>

{#if nav.shows.length > 1 || nav.teams.length > 1}
	<Toolbar label="What to show">
		{#snippet start()}
			<ShowMenu show="health" shows={nav.shows} team={nav.team} teams={nav.teams} />
		{/snippet}
	</Toolbar>
{/if}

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
		<EmptyState title="Nobody is on the Creative schedule yet" icon="team" kind="first">
			Each person on the Creative schedule shows here with their Sundays.
			{#snippet action()}
				{#if mayAdd}
					<Button
						variant="secondary"
						icon="plus"
						href="/my/team/people?team=creative&view=roster&add=1"
					>
						Add someone
					</Button>
				{/if}
			{/snippet}
		</EmptyState>
	{/if}
</Card>
