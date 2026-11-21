<script lang="ts">
	import { enhance } from '$app/forms';
	import { SLOT_KEYS, NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import EditCell from '../EditCell.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const edits = new CellEdits();

	function slotOptions(slot: SlotKey) {
		const list = data.choices.slots?.[slot]?.length
			? data.choices.slots[slot]!
			: [NOT_NEEDED, ...data.names];
		return [
			{ value: '', label: 'Needed' },
			...list.filter((v) => v !== '').map((v) => ({ value: v, label: shown(v) }))
		];
	}
	const personOptions = $derived([
		{ value: '', label: 'Nobody' },
		...data.names.map((n) => ({ value: n, label: n }))
	]);
	const options = $derived(Object.fromEntries(SLOT_KEYS.map((k) => [k, slotOptions(k)])));
</script>

<div class="page-wrap">
	{#if data.services.length === 0}
		<section class="adm-card"><p>No Sundays in the rota copy for the next eight weeks.</p></section>
	{:else}
		<section class="adm-card sched" aria-label="Schedule, next {data.weeks} weeks">
			<p class="adm-muted">
				Choose a name, then press Save. If someone else changed the same job first, you will see
				what it says now and your choice stays on screen.
			</p>
			<div class="adm-scroll">
				<table class="adm-table grid">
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
						</tr>
					</thead>
					{#each data.services as s (s.id)}
						{@const day = fmtDay(s.date)}
						{@const addKey = cellKey.away(s.id, '')}
						<tbody class="week">
							<tr>
								<th scope="row" class="when">
									{day}
									{#if s.special}<span class="special">Special service</span>{/if}
								</th>
								{#each SLOT_KEYS as k (k)}
									<td>
										<span class="cell-label">
											<span class="job {SLOT_INFO[k].tone}">{SLOT_INFO[k].job}</span>
											{SLOT_INFO[k].service}
										</span>
										<EditCell
											{edits}
											key={cellKey.slot(s.id, k)}
											server={s.slots[k]}
											action="?/slot"
											label="{SLOT_INFO[k].service} {SLOT_INFO[k].job}, {day}"
											fields={{ id: s.id, slot: k }}
											options={options[k]}
											needed
											shownValue={shown}
										/>
									</td>
								{/each}
							</tr>
							<tr class="extra">
								<td colspan={SLOT_KEYS.length + 1}>
									<div class="extra-in">
										<div class="person">
											<span class="extra-label">Standby</span>
											<EditCell
												{edits}
												key={cellKey.standby(s.id)}
												server={s.standby}
												action="?/standby"
												label="Standby, {day}"
												fields={{ id: s.id }}
												options={personOptions}
											/>
										</div>
										<div class="person">
											<span class="extra-label">Learning</span>
											<EditCell
												{edits}
												key={cellKey.learning(s.id)}
												server={s.learning}
												action="?/learning"
												label="Learning, {day}"
												fields={{ id: s.id }}
												options={personOptions}
											/>
										</div>
										<div class="away">
											<span class="extra-label">Away</span>
											<ul class="adm-tags">
												{#each s.away as p (p)}
													{@const k = cellKey.away(s.id, p)}
													<li>
														<form method="POST" action="?/away" use:enhance={edits.enhancer(k)}>
															<input type="hidden" name="id" value={s.id} />
															<input type="hidden" name="person" value={p} />
															<input type="hidden" name="away" value="false" />
															<button
																class="adm-btn tap"
																aria-label="{p} is away {day}. Remove"
																disabled={!!edits.pending[k] || !!edits.saved[k]}
															>
																{p}<span aria-hidden="true">
																	{edits.saved[k] ? ', removed, updating' : ', remove'}
																</span>
															</button>
														</form>
														{#if edits.problems[k]}<p class="adm-problem" role="alert">
																{edits.problems[k].message}
															</p>{/if}
													</li>
												{:else}
													<li class="adm-muted">Nobody</li>
												{/each}
											</ul>
											<form
												method="POST"
												action="?/away"
												class="add"
												use:enhance={edits.enhancer(addKey)}
											>
												<input type="hidden" name="id" value={s.id} />
												<input type="hidden" name="away" value="true" />
												<select
													name="person"
													class="adm-select"
													aria-label="Add someone who is away {day}"
												>
													<option value="">Add someone away</option>
													{#each data.names.filter((n) => !s.away.includes(n)) as n (n)}
														<option value={n}>{n}</option>
													{/each}
												</select>
												<button class="adm-btn tap" disabled={!!edits.pending[addKey]}>Add</button>
											</form>
											{#if edits.saved[addKey]}<p class="adm-saved" role="status">
													Saved. It shows here in a few seconds.
												</p>{/if}
											{#if edits.problems[addKey]}<p class="adm-problem" role="alert">
													{edits.problems[addKey].message}
												</p>{/if}
										</div>
										<div class="note">
											<span class="extra-label">Note</span>
											<EditCell
												{edits}
												key={cellKey.note(s.id)}
												server={s.note}
												action="?/note"
												label="Note, {day}"
												fields={{ id: s.id }}
											/>
										</div>
									</div>
								</td>
							</tr>
						</tbody>
					{/each}
				</table>
			</div>
		</section>
	{/if}
</div>

<style>
	.grid th.when {
		white-space: nowrap;
		font-weight: 700;
	}
	.special {
		display: block;
		font-size: 15px;
		font-weight: 600;
		color: var(--ink3);
	}
	.grid tr:first-child td {
		min-width: 7rem;
	}
	.grid th,
	.grid td {
		padding: 8px 5px;
	}
	.person :global(.cell) {
		min-width: 10rem;
	}
	.extra td {
		border-top: 0;
		padding-top: 0;
	}
	.extra-in {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 28px;
		align-items: flex-start;
		padding-bottom: 8px;
	}
	.away,
	.note,
	.person {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.note {
		flex: 1 1 18rem;
	}
	.note :global(.cell) {
		flex: 1 1 14rem;
	}
	.away ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.extra-label {
		font-weight: 700;
	}
	.add {
		display: flex;
		gap: 6px;
	}
	.add .adm-select {
		width: auto;
	}
	.week + .week tr:first-child > * {
		border-top: 2px solid var(--ln);
	}
	.cell-label {
		display: none;
	}

	/* Below 1280px: each Sunday is a card listing its jobs, no grid. */
	@media (max-width: 1279px) {
		.adm-scroll {
			overflow: visible;
		}
		.grid,
		.grid tbody,
		.grid tr,
		.grid th,
		.grid td {
			display: block;
			min-width: 0;
		}
		.grid thead {
			display: none;
		}
		.week {
			border: 2px solid var(--ln);
			border-radius: 14px;
			padding: 6px 12px 10px;
			margin-bottom: 16px;
		}
		.grid th,
		.grid td,
		.week + .week tr:first-child > * {
			border-top: 0;
			padding: 8px 0;
		}
		.grid th.when {
			font-family: var(--serif);
			font-size: 20px;
		}
		.cell-label {
			display: flex;
			align-items: center;
			gap: 8px;
			font-weight: 600;
			margin-bottom: 6px;
		}
		.extra-in,
		.away,
		.note,
		.person,
		.add {
			flex-direction: column;
			align-items: stretch;
		}
		.add .adm-select {
			width: 100%;
		}
		.grid tr:first-child td,
		.person :global(.cell) {
			min-width: 0;
		}
	}
	@media (min-width: 640px) and (max-width: 1279px) {
		.grid tr:first-child {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
			gap: 0 16px;
		}
		.grid th.when {
			grid-column: 1 / -1;
		}
		.extra-in,
		.away,
		.note,
		.person,
		.add {
			flex-direction: row;
			align-items: center;
		}
		.add .adm-select {
			width: auto;
		}
	}
</style>
