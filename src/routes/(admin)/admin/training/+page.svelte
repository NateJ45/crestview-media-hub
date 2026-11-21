<script lang="ts">
	import { TRAINING_INFO, TRAINING_JOBS, cellKey } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import EditCell from '../EditCell.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const edits = new CellEdits();
	const options = $derived(data.choices.map((c) => ({ value: c, label: c })));
	const count = (job: (typeof TRAINING_JOBS)[number]) =>
		data.training.filter((t) => t[job] === 'Trained').length;
</script>

<div class="page-wrap">
	<div class="adm-stats">
		{#each TRAINING_JOBS as j (j)}
			<p class="adm-stat">
				<strong>{count(j)}</strong><span>trained on {TRAINING_INFO[j].job}</span>
			</p>
		{/each}
	</div>
	<section class="adm-card" aria-label="Training matrix">
		{#if data.training.length === 0}
			<p>The Training tab is empty in the rota copy.</p>
		{:else}
			<div class="adm-scroll">
				<table class="adm-table matrix">
					<thead>
						<tr>
							<th scope="col">Name</th>
							{#each TRAINING_JOBS as j (j)}
								<th scope="col">
									<span class="job {TRAINING_INFO[j].tone}">{TRAINING_INFO[j].job}</span>
								</th>
							{/each}
							<th scope="col">Note</th>
						</tr>
					</thead>
					<tbody>
						{#each data.training as t (t.name)}
							<tr>
								<th scope="row">{t.name}</th>
								{#each TRAINING_JOBS as j (j)}
									<td>
										<span class="cell-label">
											<span class="job {TRAINING_INFO[j].tone}">{TRAINING_INFO[j].job}</span>
										</span>
										<EditCell
											{edits}
											key={cellKey.training(t.name, j)}
											server={t[j]}
											action="?/training"
											label="{TRAINING_INFO[j].job}, {t.name}"
											fields={{ name: t.name, job: j }}
											{options}
										/>
									</td>
								{/each}
								<td class="adm-muted">{t.note}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>

<style>
	.matrix td {
		min-width: 10rem;
	}
	.matrix th[scope='row'] {
		white-space: nowrap;
	}
	.cell-label {
		display: none;
	}
	@media (max-width: 1279px) {
		.adm-scroll {
			overflow: visible;
		}
		.matrix,
		.matrix tbody,
		.matrix tr,
		.matrix th,
		.matrix td {
			display: block;
			min-width: 0;
		}
		.matrix thead {
			display: none;
		}
		.matrix tr {
			border: 2px solid var(--ln);
			border-radius: 14px;
			padding: 6px 12px 10px;
			margin-bottom: 14px;
		}
		.matrix th,
		.matrix td {
			border-top: 0;
			padding: 6px 0;
		}
		.matrix th[scope='row'] {
			font-family: var(--serif);
			font-size: 20px;
		}
		.cell-label {
			display: block;
			margin-bottom: 4px;
		}
	}
</style>
