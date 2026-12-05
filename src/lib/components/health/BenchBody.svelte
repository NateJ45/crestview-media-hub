<script lang="ts">
	// "Bench by job": trained (solid) and training (hatched) per job against the number needed,
	// then the chance a Sunday is short of each job today and at that number: a short value with
	// a one-line meaning ("0.7%", "1 Sunday in 3 years"), the away-rate caveat said once under
	// the table, and one sentence instead of the table when no job is at risk.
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

	/** A short value ("0.7%") and its one-line meaning ("1 Sunday in 3 years"); 52 service days a year. */
	function shortWords(p: number): { value: string; meaning: string } {
		if (p >= 0.999) return { value: '100%', meaning: 'every Sunday' };
		if (p <= 0) return { value: '0%', meaning: '' };
		const perYear = p * 52;
		const value = p < 0.001 ? 'under 0.1%' : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
		if (perYear >= 1.5) return { value, meaning: `${Math.round(perYear)} Sundays a year` };
		if (perYear >= 0.75) return { value, meaning: '1 Sunday a year' };
		const years = 1 / perYear;
		if (years > 100) return { value, meaning: 'under once in 100 years' };
		return { value, meaning: `1 Sunday in ${Math.round(years)} years` };
	}
	const pct = (v: number) => `${Math.round(v * 100)}%`;
	const anyRisk = $derived(bench.some((b) => b.short > 0 || b.shortAtTarget > 0));
</script>

<div class="split">
	<div>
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
	</div>
	<div>
		<h3 class="hl-h">Chance a Sunday is short</h3>
		{#if !anyRisk}
			<p class="hl-calm">
				{awayRate > 0
					? `At this away rate (${pct(awayRate)} of the team on a typical Sunday), no job is likely to be short.`
					: 'No one was marked away in the last 52 weeks, so no Sunday is at risk yet.'}
			</p>
		{:else}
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
							{@const now = shortWords(b.short)}
							{@const then = shortWords(b.shortAtTarget)}
							<tr>
								<th scope="row">
									<span class="hl-with-sw">
										<i class="hl-sw" style:background="var(--{TRAINING_INFO[b.job].tone}solid)"></i>
										{TRAINING_INFO[b.job].job}
									</span>
									<small>{b.trained} trained, {b.perSunday} a Sunday</small>
								</th>
								<td data-label="Today">
									<strong>{now.value}</strong>{#if now.meaning}<small>{now.meaning}</small>{/if}
								</td>
								<td data-label="With {b.needed} trained">
									<strong>{then.value}</strong>{#if then.meaning}<small>{then.meaning}</small>{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="hl-fine">
				{pct(awayRate)} of the team was away on a typical Sunday over the last 52 weeks. People are treated
				as away independently, so read these as the best case: absences bunch up at holidays.
			</p>
		{/if}
	</div>
</div>

<style>
	/* From 1024px the chart and the table sit side by side, so the card uses the width. */
	.split {
		display: grid;
		gap: var(--s-6) var(--s-8);
		min-width: 0;
	}
	.split > div {
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.split {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		}
		.split > div + div :global(.hl-h) {
			margin-top: 0;
		}
	}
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
		font-weight: var(--w-semi);
		color: var(--ink3);
	}
	tbody th {
		font-weight: var(--w-semi);
	}
	small {
		display: block;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink3);
	}
	td strong {
		font-weight: var(--w-semi);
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
			font-weight: var(--w-semi);
			color: var(--ink2);
		}
	}
</style>
