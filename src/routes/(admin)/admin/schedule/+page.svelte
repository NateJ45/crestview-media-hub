<script lang="ts">
	import { enhance } from '$app/forms';
	import { SLOT_KEYS, NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { rise, vtName } from '#lib/motion.js';
	import { Badge, Card, EmptyState } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import EditCell from '../EditCell.svelte';
	import { dateParts, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

	const edits = new CellEdits();
	let onlyGaps = $state(false);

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

	const gapsIn = (s: (typeof data.services)[number]) =>
		SLOT_KEYS.filter((k) => s.slots[k] === '').length;
	const withGaps = $derived(data.services.filter((s) => gapsIn(s) > 0));
	const shownServices = $derived(onlyGaps ? withGaps : data.services);
	// One anchor (and one shared-element name) per date, on its first service.
	const firstOfDate = $derived(
		new Set(
			data.services
				.filter((s, i, all) => all.findIndex((x) => x.date === s.date) === i)
				.map((s) => s.id)
		)
	);
</script>

<AdminHeader>
	{#snippet meta()}
		{#if edits.unsaved > 0}
			<span in:rise={{ y: 4 }}>
				<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>
			</span>
		{/if}
	{/snippet}
</AdminHeader>

{#if data.services.length === 0}
	<Card>
		<EmptyState title="No Sundays in the rota copy for the next eight weeks" icon="calendar">
			Add the Sundays in the Schedule tab of the Sheet; they show up here a few seconds later.
		</EmptyState>
	</Card>
{:else}
	<div class="adm-toolbar">
		<div class="adm-toggle" role="group" aria-label="Which Sundays to show">
			<button type="button" aria-pressed={!onlyGaps} onclick={() => (onlyGaps = false)}>
				All ({data.services.length})
			</button>
			<button type="button" aria-pressed={onlyGaps} onclick={() => (onlyGaps = true)}>
				With gaps ({withGaps.length})
			</button>
		</div>
		<p class="adm-count help">
			Choose a name, then Save. <kbd>Enter</kbd> saves, <kbd>Esc</kbd> puts it back. If someone else changed
			it first, you see theirs and keep yours on screen.
		</p>
	</div>

	{#if shownServices.length === 0}
		<Card>
			<EmptyState title="No gaps in the next eight weeks" icon="calendar">
				Every job has a name. Show all Sundays to change one.
			</EmptyState>
		</Card>
	{:else}
		<section class="sched" aria-label="Schedule, next {data.weeks} weeks">
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="adm-scroll box" tabindex="0" aria-label="Schedule grid, scrolls sideways">
				<table class="adm-table grid">
					<thead>
						<tr>
							<th scope="col" class="pin">Sunday</th>
							{#each SLOT_KEYS as k (k)}
								<th scope="col">
									<span class="colhead">
										<Badge tone={SLOT_INFO[k].service === 'Traditional' ? 'svcT' : 'svcC'}>
											{SLOT_INFO[k].service}
										</Badge>
										<Badge tone={SLOT_INFO[k].tone as Tone} dot>{SLOT_INFO[k].job}</Badge>
									</span>
								</th>
							{/each}
						</tr>
					</thead>
					{#each shownServices as s (s.id)}
						{@const day = fmtDay(s.date)}
						{@const d = dateParts(s.date)}
						{@const gaps = gapsIn(s)}
						{@const first = firstOfDate.has(s.id)}
						{@const addKey = cellKey.away(s.id, '')}
						<tbody class="week" id={first ? `week-${s.date}` : undefined}>
							<tr class="main">
								<th scope="row" class="when pin">
									<span class="when-in">
										<span
											class="adm-date"
											class:warn={gaps > 0}
											style:view-transition-name={first ? vtName('week', s.date) : undefined}
											aria-hidden="true"
										>
											<small>{d.month}</small><strong>{d.day}</strong>
										</span>
										<span class="when-text">
											<span class="when-day">{day}</span>
											<span class="when-tags">
												{#if gaps > 0}<Badge tone="warn">
														{gaps}
														{gaps === 1 ? 'gap' : 'gaps'}
													</Badge>
												{:else}<Badge tone="ok">All filled</Badge>{/if}
												{#if s.special}<Badge tone="info">Special service</Badge>{/if}
											</span>
										</span>
									</span>
								</th>
								{#each SLOT_KEYS as k (k)}
									<td>
										<span class="cell-label">
											<Badge tone={SLOT_INFO[k].tone as Tone} dot>{SLOT_INFO[k].job}</Badge>
											<span class="adm-meta">{SLOT_INFO[k].service}</span>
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
								<td class="pin extra-pin" aria-hidden="true"></td>
								<td colspan={SLOT_KEYS.length}>
									<div class="extra-in">
										<div class="part">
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
										<div class="part">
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
										<div class="part away">
											<span class="extra-label">Away</span>
											<ul class="adm-tags">
												{#each s.away as p (p)}
													{@const k = cellKey.away(s.id, p)}
													<li>
														<form
															method="POST"
															action="?/away"
															use:enhance={edits.enhancer(k)}
															class="chip"
															class:gone={!!edits.saved[k]}
														>
															<input type="hidden" name="id" value={s.id} />
															<input type="hidden" name="person" value={p} />
															<input type="hidden" name="away" value="false" />
															<span class="chip-name">{p}</span>
															<button
																class="chip-x"
																aria-label="{p} is away {day}. Remove"
																disabled={!!edits.pending[k] || !!edits.saved[k]}
															>
																{edits.saved[k]
																	? 'Removed'
																	: edits.pending[k]
																		? 'Removing'
																		: 'Remove'}
															</button>
														</form>
														{#if edits.problems[k]}<p class="adm-problem" role="alert" in:rise>
																{edits.problems[k].message}
															</p>{/if}
													</li>
												{:else}
													<li class="adm-meta nobody">Nobody</li>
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
												<button class="adm-btn" disabled={!!edits.pending[addKey]}>
													{edits.pending[addKey] ? 'Adding' : 'Add'}
												</button>
											</form>
											{#if edits.saved[addKey]}<p class="adm-saved" role="status" in:rise>
													Saved. It shows here in a few seconds.
												</p>{/if}
											{#if edits.problems[addKey]}<p class="adm-problem" role="alert" in:rise>
													{edits.problems[addKey].message}
												</p>{/if}
										</div>
										<div class="part note">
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
{/if}

<style>
	.help {
		flex: 1 1 22rem;
		margin: 0;
	}
	@media (max-width: 639px) {
		.help {
			display: none;
		}
	}
	kbd {
		font: inherit;
		font-weight: 700;
		padding: 0 6px;
		border-radius: 6px;
		border: 1px solid var(--ln2);
		background: var(--sf);
		color: var(--ink2);
	}
	.box {
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.week {
		scroll-margin-top: var(--s-6);
	}
	.when-in {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.when-text {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.when-day {
		font-weight: 700;
		white-space: nowrap;
	}
	.when-tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.colhead {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
	}
	.cell-label {
		display: none;
	}
	.extra td {
		border-top: 0;
		padding-top: 0;
		background: var(--sf);
	}
	.extra-in {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-6);
		align-items: flex-start;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.part {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-width: 0;
	}
	.part :global(.cell) {
		min-width: 11rem;
	}
	.note {
		flex: 1 1 20rem;
	}
	.note :global(.cell) {
		flex: 1 1 16rem;
	}
	.extra-label {
		font-weight: 700;
		color: var(--ink2);
	}
	.away ul {
		align-items: center;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding-left: var(--s-3);
		border-radius: var(--r-pill);
		border: 1px solid var(--ln2);
		background: var(--sf);
		font-weight: 600;
		transition: opacity var(--dur-2) var(--press);
	}
	.chip.gone {
		opacity: 0.55;
	}
	.chip-x {
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--badink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 700;
		cursor: pointer;
	}
	@media (hover: hover) {
		.chip-x:hover:not(:disabled) {
			background: var(--badbg);
		}
	}
	.chip-x:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.chip-x:disabled {
		color: var(--ink3);
		cursor: default;
	}
	.add {
		display: flex;
		gap: var(--s-2);
	}
	.add .adm-select {
		width: auto;
	}
	.week + .week tr.main > * {
		border-top: 2px solid var(--ln2);
	}

	/* From 1280px: the grid, scrolling in its own box with the header and Sunday sticky. */
	@media (min-width: 1280px) {
		.box {
			max-height: calc(100dvh - 15rem);
			min-height: 24rem;
		}
		/* Fixed columns so the extras row wraps instead of widening the grid. */
		.grid {
			table-layout: fixed;
			min-width: 66rem;
		}
		.grid thead th:first-child {
			width: 12rem;
		}
		.grid tr.main td {
			padding-inline: var(--s-1);
		}
		.grid tr.main td :global(.adm-select) {
			padding-left: var(--s-2);
		}
	}

	/* Below 1280px: each Sunday is its own card listing its jobs, no grid. */
	@media (max-width: 1279px) {
		.box {
			overflow: visible;
			background: transparent;
			box-shadow: none;
			border-radius: 0;
		}
		.grid,
		.grid tbody,
		.grid tr,
		.grid th,
		.grid td {
			display: block;
			min-width: 0;
			position: static;
			box-shadow: none;
		}
		.grid thead,
		.extra-pin {
			display: none;
		}
		.week {
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
			padding: var(--s-4) var(--s-4) var(--s-4);
			margin-bottom: var(--s-4);
		}
		.grid th,
		.grid td,
		.week + .week tr.main > * {
			border-top: 0;
			padding: var(--s-2) 0;
			background: transparent;
		}
		.grid th.when {
			padding-bottom: var(--s-3);
		}
		.when-day {
			font-size: var(--t-md);
		}
		.cell-label {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			margin-bottom: var(--s-2);
		}
		.extra-in {
			margin-top: var(--s-2);
			flex-direction: column;
			align-items: stretch;
			padding: var(--s-4);
		}
		.part,
		.add {
			flex-direction: column;
			align-items: stretch;
		}
		.add .adm-select {
			width: 100%;
		}
		.part :global(.cell) {
			min-width: 0;
		}
	}
	@media (min-width: 640px) and (max-width: 1279px) {
		.grid tr.main {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
			gap: 0 var(--s-4);
		}
		.grid th.when {
			grid-column: 1 / -1;
		}
		.part,
		.add {
			flex-direction: row;
			align-items: center;
		}
		.add .adm-select {
			width: auto;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chip {
			transition: none;
		}
	}
</style>
