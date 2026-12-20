<script lang="ts">
	// How many people each job needs, one stepper a job, team by team (the "Add a service" and
	// "Change this service" panels). Only the teams whose numbers this person sets are drawn.
	import { catalog } from '#lib/catalog.js';
	import { CountStepper, FieldGroup } from '#lib/components/ui/index.js';
	import { byDesk } from '#lib/team-pick.js';

	let {
		teams,
		counts = $bindable()
	}: {
		teams: readonly ('av' | 'creative')[];
		counts: Record<string, number>;
	} = $props();
	const jobsOf = (team: string) =>
		catalog().jobs.filter((j) => j.team === team && !j.retired && !j.dayWide);
</script>

{#each teams.filter((t) => jobsOf(t).length) as team (team)}
	<FieldGroup label="{byDesk(team, { av: 'AV Team', creative: 'Creative' })} places">
		<div class="list">
			{#each jobsOf(team) as j (j.key)}
				<div class="count">
					<span>{j.name}</span>
					<CountStepper
						label="{j.name} needed"
						zero="None"
						bind:value={() => counts[j.key] ?? 0, (v) => (counts[j.key] = v)}
					/>
				</div>
			{/each}
		</div>
	</FieldGroup>
{/each}

<style>
	.list {
		display: grid;
	}
	.count {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		border-bottom: 1px solid var(--ln);
	}
	.count:last-child {
		border-bottom: 0;
	}
</style>
