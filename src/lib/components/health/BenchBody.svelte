<script lang="ts">
	// "Bench by job": trained (solid) and training (hatched) per job against the number needed,
	// then the chance a Sunday is short of each job today and at that number, in words a year
	// of 52 service days makes plain ("0.7%, about 1 Sunday every 3 years").
	import { BarChart } from '#lib/components/ui/index.js';
	import { TRAINING_INFO } from '#lib/admin-info.js';
	import type { BenchJob } from '#lib/rota-health.js';
	import './health.css';

	let { bench, awayRate }: { bench: BenchJob[]; awayRate: number } = $props();

	const bars = $derived(
		bench.map((b) => {
			const info = TRAINING_INFO[b.job];
			const color = `var(--${info.tone}solid)`;
			return {
				// "ProPresenter" does not fit four across at 320px; the table names it in full.
				label: b.job === 'pro' ? 'Pro' : info.job,
				long: info.job,
				value: 0,
				text: `${b.trained} of ${b.needed}`,
				color,
				parts: [
					{ name: 'Trained', value: b.trained, color },
					{ name: 'Training', value: b.learning, color, hatch: true }
				]
			};
		})
	);

	/** "0.7%, about 1 Sunday every 3 years" (a year here is 52 service days). */
	function shortWords(p: number): string {
		if (p >= 0.999) return '100%, every Sunday';
		if (p <= 0) return '0%, never at this away rate';
		const perYear = p * 52;
		const share = p < 0.001 ? 'under 0.1%' : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
		if (perYear >= 1.5) return `${share}, about ${Math.round(perYear)} Sundays a year`;
		if (perYear >= 0.75) return `${share}, about 1 Sunday a year`;
		const years = 1 / perYear;
		if (years > 100) return `${share}, less than once in 100 years`;
		return `${share}, about 1 Sunday every ${Math.round(years)} years`;
	}
	const pct = (v: number) => `${Math.round(v * 100)}%`;
</script>

<p class="hl-reading">
	People trained on each job against the number needed for each to serve about 1 Sunday in 3.
	Striped means still training.
</p>
<BarChart
	data={bars}
	caption="Trained and training people by job, with the number needed"
	unit={['person', 'people']}
	solid
	height={180}
/>
<p class="hl-key">
	<span><i class="hl-sw" style:background="var(--ink2)"></i>Trained</span>
	<span><i class="hl-sw hatch" style:--c="var(--ink2)"></i>Training</span>
	<span>Bars use each job's colour; the job is named under the bar.</span>
</p>

<h3 class="hl-h">Chance a Sunday is short</h3>
<div class="wrap">
	<table>
		<thead>
			<tr>
				<th scope="col">Job</th>
				<th scope="col">Today</th>
				<th scope="col">With the number needed</th>
			</tr>
		</thead>
		<tbody>
			{#each bench as b (b.job)}
				<tr>
					<th scope="row">
						<span class="hl-with-sw">
							<i class="hl-sw" style:background="var(--{TRAINING_INFO[b.job].tone}solid)"></i>
							{TRAINING_INFO[b.job].job}
						</span>
						<small>{b.trained} trained, {b.perSunday} a Sunday</small>
					</th>
					<td data-label="Today">{shortWords(b.short)}</td>
					<td data-label="With the number needed">
						{shortWords(b.shortAtTarget)} <small>({b.needed} trained)</small>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
<p class="hl-fine">
	On a typical Sunday over the last 52 weeks, {pct(awayRate)} of the team was marked away. The chances
	assume people are away independently; real absences bunch up at holidays, so read them as the best case.
	A year here is 52 service days.
</p>

<style>
	.wrap {
		min-width: 0;
		container-type: inline-size;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		vertical-align: top;
		padding: var(--s-2) var(--s-3) var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	thead th {
		border-top: 0;
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--ink3);
	}
	tbody th {
		font-weight: 600;
	}
	small {
		display: block;
		font-size: var(--t-sm);
		font-weight: 400;
		color: var(--ink3);
	}
	td small {
		display: inline;
	}
	/* Narrow cards: each job becomes a short block, the column name written before each value. */
	@container (max-width: 480px) {
		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		tbody tr {
			display: block;
			padding: var(--s-2) 0;
			border-top: 1px solid var(--ln);
		}
		tbody th,
		tbody td {
			display: block;
			border-top: 0;
			padding: var(--s-1) 0;
		}
		tbody td::before {
			content: attr(data-label) ': ';
			font-weight: 600;
			color: var(--ink2);
		}
	}
</style>
