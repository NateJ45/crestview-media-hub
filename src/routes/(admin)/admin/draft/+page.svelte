<script lang="ts">
	import { SLOT_KEYS } from '#lib/rota-types.js';
	import { SLOT_INFO, shown } from '#lib/admin-info.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="page-wrap">
	<section class="adm-card" aria-label="Draft rota">
		{#if data.draft.length === 0}
			<p>The Draft Rota tab is empty. Run the draft from the Sheet to fill it.</p>
		{:else}
			<p class="adm-muted">
				Read only. Nothing here is on the Schedule until it is applied in the Sheet.
			</p>
			<div class="adm-scroll">
				<table class="adm-table draft">
					<thead>
						<tr>
							<th scope="col">Sunday</th>
							{#each SLOT_KEYS as k (k)}
								<th scope="col">
									<span
										class="svc"
										class:trad={SLOT_INFO[k].service === 'Traditional'}
										class:cont={SLOT_INFO[k].service === 'Contemporary'}
									>
										{SLOT_INFO[k].short}
									</span><br />
									<span class="job {SLOT_INFO[k].tone}">{SLOT_INFO[k].job}</span>
								</th>
							{/each}
							<th scope="col">Standby</th>
							<th scope="col">Learning</th>
							<th scope="col">Away</th>
						</tr>
					</thead>
					<tbody>
						{#each data.draft as s (s.id)}
							<tr>
								<th scope="row">{fmtDay(s.date)}</th>
								{#each SLOT_KEYS as k (k)}
									<td class:needed={s.slots[k] === ''}>
										<span class="cell-label">{SLOT_INFO[k].short} {SLOT_INFO[k].job}: </span>{shown(
											s.slots[k]
										)}
									</td>
								{/each}
								<td><span class="cell-label">Standby: </span>{s.standby}</td>
								<td><span class="cell-label">Learning: </span>{s.learning}</td>
								<td><span class="cell-label">Away: </span>{s.away.join(', ')}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>

<style>
	.draft th[scope='row'] {
		white-space: nowrap;
	}
	.needed {
		color: #b3261e;
		font-weight: 700;
	}
	.cell-label {
		display: none;
	}
	@media (prefers-color-scheme: dark) {
		.needed {
			color: #ffb4ab;
		}
	}
	@media (max-width: 1279px) {
		.adm-scroll {
			overflow: visible;
		}
		.draft,
		.draft tbody,
		.draft tr,
		.draft th,
		.draft td {
			display: block;
		}
		.draft thead {
			display: none;
		}
		.draft tr {
			border: 2px solid var(--ln);
			border-radius: 14px;
			padding: 8px 12px;
			margin-bottom: 14px;
		}
		.draft th,
		.draft td {
			border-top: 0;
			padding: 4px 0;
		}
		.draft th[scope='row'] {
			font-family: var(--serif);
			font-size: 20px;
		}
		.cell-label {
			display: inline;
			color: var(--ink3);
		}
	}
</style>
