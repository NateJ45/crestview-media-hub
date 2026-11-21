<script lang="ts">
	// The Schedule editor. From 1280px: one compact row per Sunday, the six jobs across,
	// and the extras (standby, learning, away, note) in a drawer under the row that opens
	// on a click. The page scrolls, never the grid. Below 1280px: one Sunday at a time,
	// with earlier / later buttons and a jump list.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { SLOT_KEYS, NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { rise, vtName } from '#lib/motion.js';
	import { Badge, Card, EmptyState, StatusMark } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import EditCell from '../EditCell.svelte';
	import { dateParts, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';
	type Svc = (typeof data.services)[number];

	let { data }: PageProps = $props();

	const edits = new CellEdits();
	let onlyGaps = $state(false);
	/** Which Sundays have their extras drawer open. */
	let open = $state<Record<string, boolean>>({});
	/** The Sunday on screen below 1280px. */
	let idx = $state(0);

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

	// One header pill per service: the run of columns that belong to it.
	const groups = SLOT_KEYS.reduce<{ service: string; span: number }[]>((out, k) => {
		const last = out.at(-1);
		if (last && last.service === SLOT_INFO[k].service) last.span++;
		else out.push({ service: SLOT_INFO[k].service, span: 1 });
		return out;
	}, []);
	const groupStart = new Set(
		SLOT_KEYS.filter(
			(k, i) => i > 0 && SLOT_INFO[k].service !== SLOT_INFO[SLOT_KEYS[i - 1]].service
		)
	);

	const gapsIn = (s: Svc) => SLOT_KEYS.filter((k) => s.slots[k] === '').length;
	const withGaps = $derived(data.services.filter((s) => gapsIn(s) > 0));
	const shownServices = $derived(onlyGaps ? withGaps : data.services);
	const cur = $derived(Math.min(idx, Math.max(0, shownServices.length - 1)));
	// One anchor (and one shared-element name) per date, on its first service.
	const firstOfDate = $derived(
		new Set(
			data.services
				.filter((s, i, all) => all.findIndex((x) => x.date === s.date) === i)
				.map((s) => s.id)
		)
	);

	/** What the closed drawer holds, in a few words. */
	function extras(s: Svc): string[] {
		const out: string[] = [];
		if (s.standby) out.push(`Standby ${s.standby}`);
		if (s.learning) out.push(`Learning ${s.learning}`);
		if (s.away.length) out.push(`${s.away.length} away`);
		if (s.note) out.push(s.note);
		return out;
	}
	const gapWords = (n: number) => (n === 0 ? 'all filled' : n === 1 ? '1 gap' : `${n} gaps`);

	// A link from the overview ("Fill Sun, Nov 29") lands on that Sunday on small screens too.
	onMount(() => {
		const m = /^#week-(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
		if (!m) return;
		const i = data.services.findIndex((s) => s.date === m[1]);
		if (i >= 0) idx = i;
	});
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
		<!-- Below 1280px: one Sunday at a time. -->
		<nav class="pager" aria-label="Which Sunday">
			<button
				type="button"
				class="adm-btn step"
				disabled={cur === 0}
				onclick={() => (idx = cur - 1)}
			>
				<span class="flip" aria-hidden="true"><Icon name="arrow-right" size={20} /></span>
				Earlier
			</button>
			<select
				class="adm-select jump"
				aria-label="Go to a Sunday"
				value={String(cur)}
				onchange={(e) => (idx = Number(e.currentTarget.value))}
			>
				{#each shownServices as s, i (s.id)}
					<option value={String(i)}>{fmtDay(s.date)}, {gapWords(gapsIn(s))}</option>
				{/each}
			</select>
			<button
				type="button"
				class="adm-btn step"
				disabled={cur >= shownServices.length - 1}
				onclick={() => (idx = cur + 1)}
			>
				Later
				<Icon name="arrow-right" size={20} />
			</button>
		</nav>

		<section class="sched" aria-label="Schedule, next {data.weeks} weeks">
			<div class="box">
				<table class="adm-table grid">
					<thead>
						<tr>
							<th scope="col" rowspan="2" class="c-when">Sunday</th>
							{#each groups as g (g.service)}
								<th scope="colgroup" colspan={g.span} class="c-group">
									<Badge tone={g.service === 'Traditional' ? 'svcT' : 'svcC'}>{g.service}</Badge>
								</th>
							{/each}
							<th scope="col" rowspan="2" class="c-more">Standby, away, note</th>
						</tr>
						<tr>
							{#each SLOT_KEYS as k (k)}
								<th scope="col" class="c-job" class:edge={groupStart.has(k)}>
									<span class="job">
										<span
											class="dot"
											style:background="var(--{SLOT_INFO[k].tone})"
											aria-hidden="true"
										></span>
										<span class="visually-hidden">{SLOT_INFO[k].service}</span>
										{SLOT_INFO[k].job}
									</span>
								</th>
							{/each}
						</tr>
					</thead>
					{#each shownServices as s, i (s.id)}
						{@const day = fmtDay(s.date)}
						{@const d = dateParts(s.date)}
						{@const gaps = gapsIn(s)}
						{@const first = firstOfDate.has(s.id)}
						{@const addKey = cellKey.away(s.id, '')}
						{@const sum = extras(s)}
						{@const isOpen = !!open[s.id]}
						<tbody
							class="week"
							class:cur={i === cur}
							class:gappy={gaps > 0}
							id={first ? `week-${s.date}` : undefined}
						>
							<tr class="main">
								<th scope="row" class="when">
									<span class="when-in">
										<span
											class="when-day"
											style:view-transition-name={first ? vtName('week', s.date) : undefined}
										>
											<span class="wide-only" aria-hidden="true">{d.month} {d.day}</span>
											<span class="narrow-only">{day}</span>
										</span>
										<span class="when-tags">
											{#if gaps > 0}<Badge tone="warn">
													{gaps}
													{gaps === 1 ? 'gap' : 'gaps'}
												</Badge>
											{:else}
												<span class="ok" title="All filled">
													<Icon name="check" size={20} />
													<span class="ok-word">All filled</span>
												</span>
											{/if}
											{#if s.special}<Badge tone="info">Special</Badge>{/if}
										</span>
									</span>
								</th>
								{#each SLOT_KEYS as k (k)}
									<td class="slot" class:edge={groupStart.has(k)}>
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
										{#if data.states[s.id]?.[k]}
											{@const st = data.states[s.id][k]!}
											<span class="conf-state">
												{#if st.status === 'confirmed'}
													<StatusMark>Confirmed</StatusMark>
												{:else if st.status === 'not-yet'}
													<StatusMark tone="neutral">Not yet</StatusMark>
												{:else}
													<StatusMark tone="bad">{st.who} can't make it</StatusMark>
												{/if}
											</span>
										{/if}
									</td>
								{/each}
								<td class="more-cell">
									<button
										type="button"
										class="more"
										class:has={sum.length > 0}
										aria-expanded={isOpen}
										aria-label="Standby, learning, away and note for {day}{sum.length
											? `: ${sum.join(', ')}`
											: ': nothing yet'}"
										onclick={() => (open[s.id] = !isOpen)}
									>
										<span class="more-text">
											{sum.length ? sum.join(' · ') : 'Nothing yet'}
										</span>
										<span class="chev" class:up={isOpen} aria-hidden="true">
											<Icon name="chevron" size={20} />
										</span>
									</button>
								</td>
							</tr>
							{#if isOpen}
								<tr class="extra">
									<td colspan={SLOT_KEYS.length + 2}>
										<div class="extra-in" in:rise={{ y: 6, duration: 180 }}>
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
							{/if}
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
		border-radius: var(--r-lg);
		/* clip, not auto: the corners stay round and the page (not this box) scrolls, so the
		   header row can stick to the top of the page. */
		overflow: clip;
	}
	.week {
		scroll-margin-top: 7rem;
	}
	.when-in {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
	.when-day {
		font-weight: 700;
		white-space: nowrap;
	}
	.when-tags {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
	}
	.ok {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ok);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.job {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
	}
	.cell-label {
		display: none;
	}
	/* The "I'll be there" word under a job's name. Read-only; nothing here sends anything. */
	.conf-state {
		display: block;
		padding: 2px var(--s-2) 0;
	}

	/* The drawer toggle: says what is inside, so most weeks never need opening. */
	.more {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: 44px;
		padding: 0 var(--s-2) 0 var(--s-3);
		border: 0;
		border-radius: var(--r-md);
		background: transparent;
		color: var(--ink3);
		font: inherit;
		font-size: var(--t-sm);
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.more.has {
		color: var(--ink);
		font-weight: 600;
	}
	.more-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.more[aria-expanded='true'] {
		background: var(--sf2);
		color: var(--acc);
	}
	@media (hover: hover) {
		.more:hover {
			background: var(--sf2);
			color: var(--acc);
		}
	}
	.more:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.chev {
		display: inline-flex;
		flex: none;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.up {
		transform: rotate(90deg);
	}

	.extra td {
		border-top: 0;
		padding: 0 var(--s-3) var(--s-3);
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

	/* From 1280px: the grid. Compact rows, the page scrolls, the header sticks. */
	@media (min-width: 1280px) {
		.pager,
		.narrow-only,
		.ok-word {
			display: none;
		}
		.grid {
			table-layout: fixed;
		}
		.grid .c-when {
			width: 10.5rem;
		}
		.grid .c-more {
			width: clamp(8.5rem, 13vw, 18rem);
			white-space: normal;
			line-height: 1.25;
		}
		.grid thead th {
			padding: var(--s-2) var(--s-2);
			vertical-align: middle;
		}
		.grid thead tr:first-child th {
			border-bottom: 0;
			padding-bottom: 0;
		}
		.grid thead tr:nth-child(2) th {
			top: 2.5rem;
			padding-top: var(--s-1);
		}
		.grid thead th[rowspan] {
			border-bottom: 1px solid var(--ln2);
		}
		.grid tr.main > * {
			padding: 6px var(--s-1);
			vertical-align: middle;
		}
		.grid tr.main > .when {
			padding-left: var(--s-4);
		}
		.grid .edge {
			border-left: 1px solid var(--ln2);
			padding-left: var(--s-2) !important;
		}
		.gappy .when {
			box-shadow: inset 4px 0 0 var(--warn);
		}
		.week + .week tr.main > * {
			border-top: 1px solid var(--ln);
		}
		.grid tr.main td :global(.adm-select) {
			min-height: 44px;
			padding-left: var(--s-2);
			border-width: 1px;
			border-color: transparent;
			background-color: transparent;
		}
		/* Quiet until you point at a row: names read as a table, gaps and edits stand out. */
		.grid tr.main td :global(.adm-select.needed),
		.grid tr.main td :global(.adm-select.changed) {
			border-width: 2px;
			border-color: var(--warn);
			background-color: var(--warnbg);
		}
		.grid tr.main td :global(.adm-select.changed) {
			border-color: var(--sky);
			background-color: var(--skybg);
		}
		.grid tr.main:hover td :global(.adm-select:not(.needed):not(.changed)),
		.grid tr.main td :global(.adm-select:not(.needed):not(.changed):focus-visible) {
			border-color: var(--ln2);
			background-color: var(--sf);
		}
		.grid tr.main td :global(.adm-btn) {
			padding: 0 var(--s-3);
		}
		.when-tags {
			flex-wrap: nowrap;
		}
		/* A cell being edited grows (Save, Undo, a refusal): line the row up along the top. */
		.grid tr.main:has(:global(.is-changed), :global(.is-problem)) > * {
			vertical-align: top;
		}
		.grid tr.main:has(:global(.is-changed), :global(.is-problem)) > .when {
			padding-top: var(--s-4);
		}
	}
	/* With a mouse the dropdown arrows wait for the row you point at, which also gives
	   the names the whole column. Touch screens keep the arrows. */
	@media (min-width: 1280px) and (hover: hover) {
		.grid tr.main:not(:hover) td :global(select.adm-select:not(:focus-visible)) {
			appearance: none;
		}
	}
	/* Six names across a laptop screen: the names drop one step (16px) so "Not needed"
	   fits its column. From 1536px they are back at the body size. */
	@media (min-width: 1280px) and (max-width: 1535px) {
		.grid tr.main td :global(.adm-select) {
			font-size: var(--t-sm);
		}
	}

	/* Below 1280px: one Sunday on screen as a card listing its jobs. */
	@media (max-width: 1279px) {
		.wide-only {
			display: none;
		}
		.pager {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr) auto;
			gap: var(--s-2);
			margin-bottom: var(--s-4);
		}
		.step {
			display: inline-flex;
			align-items: center;
			gap: var(--s-1);
			min-height: 52px;
		}
		.step:disabled {
			cursor: default;
			opacity: 0.45;
		}
		.flip {
			display: inline-flex;
			transform: rotate(180deg);
		}
		.jump {
			min-height: 52px;
			font-weight: 700;
		}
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
		.week:not(.cur) {
			display: none;
		}
		.week {
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
			padding: var(--s-4);
		}
		.grid th,
		.grid td {
			border-top: 0;
			padding: var(--s-2) 0;
			background: transparent;
		}
		.grid th.when {
			padding-bottom: var(--s-3);
		}
		.when-day {
			font-size: var(--t-lg);
		}
		.cell-label {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			margin-bottom: var(--s-2);
		}
		.more {
			min-height: 52px;
			border: 2px solid var(--ln2);
			font-size: var(--t-base);
		}
		.more-text {
			white-space: normal;
		}
		.more-cell::before {
			content: 'Standby, learning, away and note';
			display: block;
			font-weight: 700;
			color: var(--ink2);
			margin-bottom: var(--s-2);
		}
		.extra td {
			padding: 0;
		}
		.extra-in {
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
	@media (max-width: 479px) {
		.step {
			padding: 0 var(--s-3);
		}
	}
	@media (min-width: 640px) and (max-width: 1279px) {
		.grid tr.main {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
			gap: 0 var(--s-4);
		}
		.grid th.when,
		.grid td.more-cell {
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
		.chip,
		.more,
		.chev {
			transition: none;
		}
	}
</style>
