<script lang="ts">
	// "Longest runs": the top three as RunStrips, then everyone's run and next Sunday off.
	import { DataTable, RunStrip, type Column } from '#lib/components/ui/index.js';
	import type { PersonLoad } from '#lib/rota-health.js';
	import { fmtDay, plural } from './dates.js';
	import './health.css';

	let { people, year }: { people: PersonLoad[]; year: number } = $props();
	const withRuns = $derived(
		people
			.filter((p) => p.run)
			.sort((a, b) => b.run!.length - a.run!.length || a.rota.localeCompare(b.rota))
	);
	const cols: Column<PersonLoad>[] = [
		{ key: 'rota', label: 'Person' },
		{
			key: 'run',
			label: 'Run',
			type: 'number',
			value: (p) => plural(p.run?.length ?? 0, 'Sunday', 'Sundays')
		},
		{ key: 'off', label: 'Next off', value: (p) => (p.nextOff ? fmtDay(p.nextOff) : 'None ahead') }
	];
</script>

{#if withRuns.length === 0}
	<p class="hl-calm">Nobody has served in {year} yet.</p>
{:else}
	<p class="hl-reading">Sundays in a row without a week off. A run may cross into next year.</p>
	<div class="runs">
		{#each withRuns.slice(0, 3) as p (p.rota)}
			<RunStrip name={p.rota} days={p.run!.days} />
		{/each}
	</div>
	<details class="all" open>
		<summary>Everyone, longest run first ({withRuns.length})</summary>
		<div class="flush">
			<DataTable
				columns={cols}
				rows={withRuns}
				rowKey={(p) => p.rota}
				caption="Everyone's longest run and next Sunday off"
			/>
		</div>
	</details>
{/if}

<style>
	.all > summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.all > summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.runs {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		margin-bottom: var(--s-4);
	}
	/* From 720px the table runs to the card's edges; below, its compact cards sit inside. */
	@media (min-width: 720px) {
		.flush {
			margin: 0 calc(-1 * var(--card-pad)) calc(-1 * var(--card-pad));
			border-top: 1px solid var(--ln);
		}
	}
</style>
